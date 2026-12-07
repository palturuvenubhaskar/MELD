package com.meld.execution;

import com.fasterxml.jackson.databind.JsonNode;
import com.meld.approval.Approval;
import com.meld.approval.ApprovalRepository;
import com.meld.testsupport.ApiTestSupport;
import com.meld.usage.UsageRecord;
import com.meld.usage.UsageRecordRepository;
import com.sun.net.httpserver.HttpServer;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.assertj.core.api.Assertions.tuple;

/**
 * Runs the durable worker against a real PostgreSQL queue and a local stub
 * provider (docs/TEST.md TC-014, TC-016, TC-017, TC-022, TC-023, TC-027,
 * TC-029, TC-030).
 *
 * <p>The worker deliberately commits in short {@code REQUIRES_NEW}
 * transactions, so this suite runs without a test transaction and uses unique
 * accounts per run.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class ExecutionWorkerTest extends ApiTestSupport {

    private static final HttpServer STUB;
    private static final ExecutorService STUB_EXECUTOR = Executors.newCachedThreadPool(runnable -> {
        Thread thread = new Thread(runnable);
        thread.setDaemon(true);
        return thread;
    });
    private static final AtomicReference<String> MODE = new AtomicReference<>("success");
    private static final AtomicReference<String> LAST_BODY = new AtomicReference<>();
    private static final java.util.concurrent.atomic.AtomicInteger REQUESTS =
            new java.util.concurrent.atomic.AtomicInteger();

    static {
        try {
            STUB = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            STUB.createContext("/v1/chat/completions", exchange -> {
                REQUESTS.incrementAndGet();
                LAST_BODY.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                int status = 200;
                String body;
                switch (MODE.get()) {
                    case "slow" -> {
                        sleep(3000);
                        body = "{}";
                    }
                    case "unauthorized" -> {
                        status = 401;
                        body = "{\"error\":{\"message\":\"invalid key\"}}";
                    }
                    default -> body = "{\"model\":\"" + TEST_MODEL + "\","
                            + "\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"stub answer\"}}],"
                            + "\"usage\":{\"prompt_tokens\":12,\"completion_tokens\":5}}";
                }
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(status, bytes.length);
                try (OutputStream out = exchange.getResponseBody()) {
                    out.write(bytes);
                }
            });
            STUB.setExecutor(STUB_EXECUTOR);
            STUB.start();
        } catch (IOException ex) {
            throw new ExceptionInInitializerError(ex);
        }
    }

    @DynamicPropertySource
    static void providerBaseUrl(DynamicPropertyRegistry registry) {
        registry.add("meld.providers.base-urls.openrouter",
                () -> "http://127.0.0.1:" + STUB.getAddress().getPort() + "/v1");
    }

    @AfterAll
    static void stopStub() {
        STUB.stop(0);
        STUB_EXECUTOR.shutdownNow();
    }

    @BeforeEach
    void resetStub() {
        MODE.set("success");
        LAST_BODY.set(null);
        REQUESTS.set(0);
    }

    @Autowired private ExecutionWorker worker;
    @Autowired private ExecutionService executionService;
    @Autowired private ExecutionRepository executions;
    @Autowired private NodeExecutionRepository nodeExecutions;
    @Autowired private ExecutionLogRepository executionLogs;
    @Autowired private UsageRecordRepository usageRecords;
    @Autowired private ApprovalRepository approvals;

    @Test
    void runsSequentialNodesAndRecordsUsage() throws Exception {
        drainQueue();
        LAST_BODY.set(null);

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-seq"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Sequential"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Sequencer", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"Research {{input.topic}}"}},
                  {"key":"transform","type":"tool","config":{"toolType":"json_transform","mapping":{"summary":"output"}}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}","summary":"{{transform.summary}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"transform"},{"source":"transform","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId,
                "{\"input\":{\"topic\":\"meld\"}}");
        drainQueue();

        Execution execution = reload(executionId);
        assertThat(execution.getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(execution.getCompletedAt()).isNotNull();

        JsonNode output = objectMapper.readTree(execution.getOutput());
        assertThat(output.get("answer").asText()).isEqualTo("stub answer");
        assertThat(output.get("summary").asText()).isEqualTo("stub answer");

        List<NodeExecution> nodes = nodeExecutions.findByExecutionOrdered(execution);
        assertThat(nodes).extracting(NodeExecution::getNodeKey)
                .containsExactly("agent", "transform", "out");
        assertThat(nodes).allSatisfy(node -> {
            assertThat(node.getStatus()).isEqualTo(NodeStatus.COMPLETED.name());
            assertThat(node.getCompletedAt()).isNotNull();
        });

        List<ExecutionLog> logs = executionLogs.findByExecution(execution, PageRequest.of(0, 100))
                .getContent();
        assertThat(logs).extracting(ExecutionLog::getEventType)
                .contains("EXECUTION_STARTED", "EXECUTION_COMPLETED")
                .containsOnlyOnce("EXECUTION_STARTED");
        assertThat(logs.stream().filter(entry -> entry.getEventType().equals("NODE_COMPLETED")).count())
                .isEqualTo(3);

        List<UsageRecord> usage = usageRecords.findByExecutionId(executionId);
        assertThat(usage).hasSize(1);
        assertThat(usage.get(0).getProvider()).isEqualTo("OPENROUTER");
        assertThat(usage.get(0).getModel()).isEqualTo(TEST_MODEL);
        assertThat(usage.get(0).getInputTokens()).isEqualTo(12L);
        assertThat(usage.get(0).getOutputTokens()).isEqualTo(5L);
        assertThat(usage.get(0).getDurationMs()).isNotNull();

        assertThat(LAST_BODY.get())
                .contains("Research meld")
                .contains("You are a test agent.")
                .doesNotContain(API_KEY);
    }

    @Test
    void runtimeUsesTheVersionSnapshotNotTheEditedAgent() throws Exception {
        drainQueue();
        LAST_BODY.set(null);

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-snapshot"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Snapshot"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Snapshot Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());

        patchJson(owner, csrf, "/api/v1/workspaces/" + workspaceId + "/agents/" + agentId,
                "{\"systemPrompt\":\"NEW PROMPT AFTER PUBLISH\"}", 200);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"frozen\"}}");
        drainQueue();

        assertThat(reload(executionId).getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(LAST_BODY.get())
                .contains("You are a test agent.")
                .contains("frozen")
                .doesNotContain("NEW PROMPT AFTER PUBLISH");
    }

    @Test
    void providerTimeoutIsPersistedAsAFailure() throws Exception {
        drainQueue();
        MODE.set("slow");

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-timeout"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Timeout"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Slow Agent", credentialId);
        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"slow\"}}");
        drainQueue();

        Execution execution = reload(executionId);
        assertThat(execution.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(execution.getErrorCode()).isEqualTo("PROVIDER_TIMEOUT");
        assertThat(execution.getErrorMessage()).doesNotContain(API_KEY);

        NodeExecution node = nodeExecutions.findByExecutionOrdered(execution).get(0);
        assertThat(node.getStatus()).isEqualTo(NodeStatus.FAILED.name());
        assertThat(node.getErrorCode()).isEqualTo("PROVIDER_TIMEOUT");

        assertThat(executionLogs.findByExecution(execution, PageRequest.of(0, 100)).getContent())
                .extracting(ExecutionLog::getEventType)
                .contains("NODE_FAILED", "EXECUTION_FAILED");
    }

    @Test
    void transientProviderFailureIsRetriedAfterTheConfiguredBackoff() throws Exception {
        drainQueue();
        MODE.set("slow");

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-retry-backoff"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Retry Backoff"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Backoff Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent",
                   "config":{"agentId":"%s","inputTemplate":"{{input.topic}}",
                             "retry":{"maxAttempts":3,"initialDelaySeconds":30,
                                      "backoffMultiplier":2,"maxDelaySeconds":120}}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"retry\"}}");
        drainQueue();

        Execution scheduled = reload(executionId);
        assertThat(scheduled.getStatus()).isEqualTo(ExecutionStatus.PENDING.name());
        assertThat(scheduled.getErrorCode()).isNull();
        assertThat(scheduled.getNextAttemptAt()).isAfter(Instant.now());
        assertThat(scheduled.getLeaseOwner()).isNull();

        assertThat(nodeExecutions.findByExecutionAndNodeKey(scheduled, "agent"))
                .singleElement()
                .satisfies(node -> {
                    assertThat(node.getStatus()).isEqualTo(NodeStatus.FAILED.name());
                    assertThat(node.getErrorCode()).isEqualTo("PROVIDER_TIMEOUT");
                    assertThat(node.getAttemptNumber()).isEqualTo(1);
                });
        assertThat(executionLogs.findByExecution(scheduled, PageRequest.of(0, 100)).getContent())
                .extracting(ExecutionLog::getEventType)
                .contains("NODE_RETRY_SCHEDULED");

        // The retry is not claimable before next_attempt_at.
        assertThat(worker.claimAndRunOne()).isFalse();

        MODE.set("success");
        Execution due = executions.findById(executionId).orElseThrow();
        due.setNextAttemptAt(Instant.now().minusSeconds(1));
        executions.saveAndFlush(due);
        drainQueue();

        Execution completed = reload(executionId);
        assertThat(completed.getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(completed.getNextAttemptAt()).isNull();
        assertThat(objectMapper.readTree(completed.getOutput()).get("answer").asText())
                .isEqualTo("stub answer");
        assertThat(nodeExecutions.findByExecutionAndNodeKey(completed, "agent"))
                .extracting(NodeExecution::getAttemptNumber, NodeExecution::getStatus)
                .containsExactly(
                        tuple(1, NodeStatus.FAILED.name()),
                        tuple(2, NodeStatus.COMPLETED.name()));
    }

    @Test
    void automaticRetryStopsAtMaxAttemptsAndFailsTheExecution() throws Exception {
        drainQueue();
        MODE.set("slow");

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-retry-exhausted"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Retry Exhausted"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Exhausted Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent",
                   "config":{"agentId":"%s","inputTemplate":"{{input.topic}}",
                             "retry":{"maxAttempts":2,"initialDelaySeconds":0,
                                      "backoffMultiplier":1,"maxDelaySeconds":0}}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"exhaust\"}}");
        drainQueue();

        Execution failed = reload(executionId);
        assertThat(failed.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(failed.getErrorCode()).isEqualTo("PROVIDER_TIMEOUT");
        assertThat(failed.getNextAttemptAt()).isNull();
        assertThat(nodeExecutions.findByExecutionAndNodeKey(failed, "agent"))
                .extracting(NodeExecution::getAttemptNumber)
                .containsExactly(1, 2);
    }

    @Test
    void permanentProviderFailureIsNotRetried() throws Exception {
        drainQueue();
        MODE.set("unauthorized");

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-no-retry"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker No Retry"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Auth Fail Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent",
                   "config":{"agentId":"%s","inputTemplate":"{{input.topic}}",
                             "retry":{"maxAttempts":5,"initialDelaySeconds":0}}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"auth\"}}");
        drainQueue();

        Execution failed = reload(executionId);
        assertThat(failed.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(failed.getErrorCode()).isEqualTo("PROVIDER_AUTH_FAILED");
        assertThat(nodeExecutions.findByExecutionAndNodeKey(failed, "agent"))
                .singleElement()
                .satisfies(node -> assertThat(node.getAttemptNumber()).isEqualTo(1));
    }

    @Test
    void blockedToolDestinationFailsTheNodeAndExecution() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-egress"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Egress"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Egress Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"{{input.topic}}"}},
                  {"key":"probe","type":"tool","config":{"toolType":"http_get","url":"https://localhost:9/probe"}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"x":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"probe"},{"source":"probe","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"egress\"}}");
        drainQueue();

        Execution execution = reload(executionId);
        assertThat(execution.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(execution.getErrorCode()).isEqualTo("TOOL_EGRESS_BLOCKED");

        List<NodeExecution> nodes = nodeExecutions.findByExecutionOrdered(execution);
        assertThat(nodes).extracting(NodeExecution::getNodeKey).containsExactly("agent", "probe");
        assertThat(nodes.get(1).getStatus()).isEqualTo(NodeStatus.FAILED.name());
        assertThat(nodes.get(1).getErrorCode()).isEqualTo("TOOL_EGRESS_BLOCKED");
    }

    @Test
    void cancellationTakesEffectAtTheNextNodeBoundary() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-cancel"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Cancel"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Cancel Agent", credentialId);
        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"cancel\"}}");

        // Simulate a cancellation requested after the row was queued but before
        // a worker picked it up. No external action has happened yet.
        Execution row = executions.findById(executionId).orElseThrow();
        row.setCancelRequestedAt(Instant.now());
        executions.saveAndFlush(row);

        drainQueue();

        Execution execution = reload(executionId);
        assertThat(execution.getStatus()).isEqualTo(ExecutionStatus.CANCELLED.name());
        assertThat(execution.getCancelRequestedAt()).isNotNull();
        assertThat(nodeExecutions.findByExecution(execution)).isEmpty();
        assertThat(executionLogs.findByExecution(execution, PageRequest.of(0, 100)).getContent())
                .extracting(ExecutionLog::getEventType)
                .contains("EXECUTION_CANCELLED");
    }

    @Test
    void expiredLeaseWithAnInFlightNodeBecomesOutcomeUnknown() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-unknown"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Unknown"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Crashed Agent", credentialId);
        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"crash\"}}");
        Execution execution = executions.findById(executionId).orElseThrow();
        execution.setStatus(ExecutionStatus.RUNNING.name());
        execution.setLeaseOwner("crashed-worker");
        execution.setLeaseExpiresAt(Instant.now().minusSeconds(60));
        execution.setStartedAt(Instant.now().minusSeconds(120));
        executions.saveAndFlush(execution);

        NodeExecution inFlight = new NodeExecution(UUID.randomUUID(), execution,
                "agent", NodeStatus.RUNNING.name(), 1);
        inFlight.setInput("{}");
        inFlight.setStartedAt(Instant.now().minusSeconds(120));
        nodeExecutions.saveAndFlush(inFlight);

        worker.recoverExpired();

        Execution recovered = reload(executionId);
        assertThat(recovered.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(recovered.getErrorCode()).isEqualTo("OUTCOME_UNKNOWN");
        assertThat(nodeExecutions.findByExecution(recovered)).singleElement()
                .satisfies(node -> assertThat(node.getStatus()).isEqualTo(NodeStatus.OUTCOME_UNKNOWN.name()));

        int attemptsBefore = nodeExecutions.findByExecution(recovered).size();
        drainQueue();

        Execution untouched = reload(executionId);
        assertThat(untouched.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(nodeExecutions.findByExecution(untouched)).hasSize(attemptsBefore);
    }

    @Test
    void expiredLeaseWithoutAnInFlightNodeReturnsToTheQueue() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-recover"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Recover"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Recovered Agent", credentialId);
        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"recover\"}}");
        Execution execution = executions.findById(executionId).orElseThrow();
        execution.setStatus(ExecutionStatus.RUNNING.name());
        execution.setLeaseOwner("crashed-worker");
        execution.setLeaseExpiresAt(Instant.now().minusSeconds(60));
        executions.saveAndFlush(execution);

        worker.recoverExpired();

        Execution queued = reload(executionId);
        assertThat(queued.getStatus()).isEqualTo(ExecutionStatus.PENDING.name());
        assertThat(queued.getLeaseOwner()).isNull();
        assertThat(queued.getLeaseExpiresAt()).isNull();

        drainQueue();
        assertThat(reload(executionId).getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
    }

    @Test
    void retryingAFailedExecutionResumesWithoutReplayingCompletedNodes() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-retry"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Retry"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Retry Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"{{input.topic}}"}},
                  {"key":"probe","type":"tool","config":{"toolType":"http_get","url":"https://localhost:9/probe"}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"x":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"probe"},{"source":"probe","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"retry\"}}");
        drainQueue();

        Execution first = reload(executionId);
        assertThat(first.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(first.getErrorCode()).isEqualTo("TOOL_EGRESS_BLOCKED");

        postJson(owner, csrf,
                "/api/v1/workspaces/" + workspaceId + "/executions/" + executionId + "/retry",
                "{}", 200);
        drainQueue();

        Execution retried = reload(executionId);
        assertThat(retried.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());

        List<NodeExecution> nodes = nodeExecutions.findByExecutionOrdered(retried);
        assertThat(nodes).filteredOn(node -> node.getNodeKey().equals("agent"))
                .singleElement()
                .satisfies(node -> {
                    assertThat(node.getStatus()).isEqualTo(NodeStatus.COMPLETED.name());
                    assertThat(node.getAttemptNumber()).isEqualTo(1);
                });
        assertThat(nodes).filteredOn(node -> node.getNodeKey().equals("probe"))
                .extracting(NodeExecution::getAttemptNumber)
                .containsExactly(1, 2);
        // The completed agent node was not replayed: the provider saw one call.
        assertThat(REQUESTS.get()).isEqualTo(1);
    }

    @Test
    void approvalPausesAndAnAuthorizedDecisionResumesTheExecution() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-approval"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Approval"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Approval Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"{{input.topic}}"}},
                  {"key":"gate","type":"approval",
                   "config":{"instructions":"Approve the release",
                             "payloadTemplate":{"summary":"{{agent.output}}"}}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"gate"},{"source":"gate","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"release\"}}");
        drainQueue();

        Execution paused = reload(executionId);
        assertThat(paused.getStatus()).isEqualTo(ExecutionStatus.WAITING_FOR_APPROVAL.name());
        assertThat(paused.getLeaseOwner()).isNull();
        assertThat(nodeExecutions.findByExecutionOrdered(paused))
                .filteredOn(node -> node.getNodeKey().equals("gate"))
                .singleElement()
                .satisfies(node -> assertThat(node.getStatus())
                        .isEqualTo(NodeStatus.WAITING_FOR_APPROVAL.name()));

        JsonNode detail = contentAsTree(getJson(owner,
                "/api/v1/workspaces/" + workspaceId + "/executions/" + executionId, 200));
        assertThat(detail.get("approvals")).hasSize(1);
        UUID approvalId = UUID.fromString(detail.get("approvals").get(0).get("id").asText());
        assertThat(detail.get("approvals").get(0).get("requestedPayload").get("instructions").asText())
                .isEqualTo("Approve the release");
        assertThat(detail.get("approvals").get(0).get("requestedPayload")
                .get("context").get("summary").asText()).isEqualTo("stub answer");

        MockHttpSession outsider = signIn(uniqueEmail("worker-approval-outsider"), csrf);
        createWorkspace(outsider, csrf, uniqueName("Approval Outsider"));
        String decisionUrl = "/api/v1/workspaces/" + workspaceId + "/executions/" + executionId
                + "/approvals/" + approvalId + "/decision";
        postJson(outsider, csrf, decisionUrl, "{\"decision\":\"APPROVE\"}", 404);

        postJson(owner, csrf, decisionUrl, "{\"decision\":\"APPROVE\",\"comment\":\"ship it\"}", 200);
        drainQueue();

        Execution completed = reload(executionId);
        assertThat(completed.getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(objectMapper.readTree(completed.getOutput()).get("answer").asText())
                .isEqualTo("stub answer");
        NodeExecution gate = nodeExecutions.findByExecutionOrdered(completed).stream()
                .filter(node -> node.getNodeKey().equals("gate"))
                .findFirst().orElseThrow();
        assertThat(gate.getStatus()).isEqualTo(NodeStatus.COMPLETED.name());
        assertThat(objectMapper.readTree(gate.getOutput()).get("decision").asText())
                .isEqualTo("APPROVED");

        Approval approval = approvals.findById(approvalId).orElseThrow();
        assertThat(approval.getStatus()).isEqualTo("APPROVED");
        assertThat(approval.getDecidedBy()).isNotNull();
        assertThat(approval.getDecidedAt()).isNotNull();
    }

    @Test
    void rejectingAnApprovalFailsTheExecutionWithoutReplay() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-reject"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Reject"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Reject Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"{{input.topic}}"}},
                  {"key":"gate","type":"approval","config":{"instructions":"Approve the release"}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"gate"},{"source":"gate","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"reject\"}}");
        drainQueue();

        Execution paused = reload(executionId);
        UUID approvalId = approvals.findByExecutionOrdered(paused).getFirst().getId();
        postJson(owner, csrf, "/api/v1/workspaces/" + workspaceId + "/executions/" + executionId
                + "/approvals/" + approvalId + "/decision", "{\"decision\":\"REJECT\"}", 200);

        Execution rejected = reload(executionId);
        assertThat(rejected.getStatus()).isEqualTo(ExecutionStatus.FAILED.name());
        assertThat(rejected.getErrorCode()).isEqualTo("EXECUTION_REJECTED");
        assertThat(nodeExecutions.findByExecutionOrdered(rejected))
                .filteredOn(node -> node.getNodeKey().equals("gate"))
                .singleElement()
                .satisfies(node -> {
                    assertThat(node.getStatus()).isEqualTo(NodeStatus.FAILED.name());
                    assertThat(node.getErrorCode()).isEqualTo("EXECUTION_REJECTED");
                });
        assertThat(approvals.findById(approvalId).orElseThrow().getStatus()).isEqualTo("REJECTED");

        int nodesBefore = nodeExecutions.findByExecutionOrdered(rejected).size();
        drainQueue();
        assertThat(nodeExecutions.findByExecutionOrdered(reload(executionId))).hasSize(nodesBefore);
    }

    @Test
    void cancellationWhileWaitingForApprovalIsImmediate() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-approval-cancel"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Approval Cancel"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Cancel Approval Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s"}},
                  {"key":"gate","type":"approval","config":{"instructions":"Approve the release"}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId), """
                [{"source":"agent","target":"gate"},{"source":"gate","target":"out"}]
                """);

        UUID executionId = start(owner, csrf, workspaceId, workflowId, "{\"input\":{}}");
        drainQueue();
        Execution paused = reload(executionId);
        UUID approvalId = approvals.findByExecutionOrdered(paused).getFirst().getId();

        postJson(owner, csrf, "/api/v1/workspaces/" + workspaceId + "/executions/"
                + executionId + "/cancel", "{}", 200);

        Execution cancelled = reload(executionId);
        assertThat(cancelled.getStatus()).isEqualTo(ExecutionStatus.CANCELLED.name());
        assertThat(approvals.findById(approvalId).orElseThrow().getStatus()).isEqualTo("CANCELLED");
        assertThat(nodeExecutions.findByExecutionOrdered(cancelled))
                .filteredOn(node -> node.getNodeKey().equals("gate"))
                .singleElement()
                .satisfies(node -> assertThat(node.getStatus()).isEqualTo(NodeStatus.CANCELLED.name()));
    }

    @Test
    void conditionRunsOnlyTheMatchingBranch() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        MockHttpSession owner = signIn(uniqueEmail("worker-condition"), csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Condition"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Branching Agent", credentialId);

        UUID workflowId = publish(owner, csrf, workspaceId, """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"{{input.topic}}"}},
                  {"key":"check","type":"condition",
                   "config":{"path":"input.topic","operator":"equals","value":"yes"}},
                  {"key":"yes","type":"output","config":{"outputTemplate":{"branch":"yes"}}},
                  {"key":"no","type":"output","config":{"outputTemplate":{"branch":"no"}}}
                ]
                """.formatted(agentId), """
                [
                  {"source":"agent","target":"check"},
                  {"source":"check","target":"yes","condition":{"branch":"true"}},
                  {"source":"check","target":"no","condition":{"branch":"false"}}
                ]
                """);

        UUID yesExecution = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"yes\"}}");
        drainQueue();

        Execution yes = reload(yesExecution);
        assertThat(yes.getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(objectMapper.readTree(yes.getOutput()).get("branch").asText()).isEqualTo("yes");
        assertThat(nodeExecutions.findByExecutionOrdered(yes))
                .extracting(NodeExecution::getNodeKey)
                .containsExactly("agent", "check", "yes");

        UUID noExecution = start(owner, csrf, workspaceId, workflowId, "{\"input\":{\"topic\":\"no\"}}");
        drainQueue();

        Execution no = reload(noExecution);
        assertThat(no.getStatus()).isEqualTo(ExecutionStatus.COMPLETED.name());
        assertThat(objectMapper.readTree(no.getOutput()).get("branch").asText()).isEqualTo("no");
        assertThat(nodeExecutions.findByExecutionOrdered(no))
                .extracting(NodeExecution::getNodeKey)
                .containsExactly("agent", "check", "no");
        assertThat(executionLogs.findByExecution(no, PageRequest.of(0, 100)).getContent())
                .extracting(ExecutionLog::getEventType)
                .contains("NODE_COMPLETED");
    }

    @Test
    void simultaneousStartsWithTheSameKeyCreateOneExecution() throws Exception {
        drainQueue();

        Cookie csrf = csrfCookie();
        String email = uniqueEmail("worker-idem");
        MockHttpSession owner = signIn(email, csrf);
        UUID workspaceId = createWorkspace(owner, csrf, uniqueName("Worker Idempotency"));
        UUID credentialId = createCredential(owner, csrf, workspaceId);
        UUID agentId = createAgent(owner, csrf, workspaceId, "Idempotent Agent", credentialId);
        UUID workflowId = publish(owner, csrf, workspaceId, simpleNodes(agentId, "{{input.topic}}"), simpleEdges());
        UUID actorId = users.findByEmailIgnoreCase(email).orElseThrow().getId();
        UUID versionId = UUID.fromString(contentAsTree(getJson(owner,
                "/api/v1/workspaces/" + workspaceId + "/workflows/" + workflowId + "/versions", 200))
                .get(0).get("id").asText());

        ExecutionDtos.StartExecutionRequest request = new ExecutionDtos.StartExecutionRequest(
                versionId,
                objectMapper.readTree("{\"topic\":\"race\"}"),
                "race-key");

        CountDownLatch ready = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<ExecutionService.StartResult> call = () -> {
                ready.await(5, TimeUnit.SECONDS);
                return executionService.start(actorId, workspaceId, workflowId, request);
            };
            Future<ExecutionService.StartResult> first = pool.submit(call);
            Future<ExecutionService.StartResult> second = pool.submit(call);
            ready.countDown();

            ExecutionService.StartResult a = first.get(10, TimeUnit.SECONDS);
            ExecutionService.StartResult b = second.get(10, TimeUnit.SECONDS);

            assertThat(a.summary().id()).isEqualTo(b.summary().id());
            assertThat(a.created() ^ b.created()).isTrue();
            assertThat(executions.findByWorkspaceIdAndIdempotencyKey(workspaceId, "race-key")).isPresent();
        } finally {
            pool.shutdownNow();
        }

        drainQueue();
    }

    private UUID publish(MockHttpSession session, Cookie csrf, UUID workspaceId,
                         String nodesJson, String edgesJson) throws Exception {
        UUID workflowId = UUID.fromString(contentAsTree(postJson(session, csrf,
                "/api/v1/workspaces/" + workspaceId + "/workflows",
                objectMapper.writeValueAsString(Map.of("name", "Worker flow " + UUID.randomUUID())), 201))
                .get("id").asText());

        postJson(session, csrf, "/api/v1/workspaces/" + workspaceId + "/workflows/" + workflowId + "/versions",
                "{\"publish\":true,\"nodes\":" + nodesJson + ",\"edges\":" + edgesJson + "}", 201);
        return workflowId;
    }

    private UUID start(MockHttpSession session, Cookie csrf, UUID workspaceId, UUID workflowId,
                       String body) throws Exception {
        return UUID.fromString(contentAsTree(postJson(session, csrf,
                "/api/v1/workspaces/" + workspaceId + "/workflows/" + workflowId + "/executions",
                body, 201)).get("id").asText());
    }

    private Execution reload(UUID executionId) {
        return executions.findById(executionId).orElseThrow();
    }

    private void drainQueue() {
        for (int i = 0; i < 50; i++) {
            if (!worker.claimAndRunOne()) {
                return;
            }
        }
        fail("The execution queue did not drain");
    }

    private static String simpleNodes(UUID agentId, String inputTemplate) {
        return """
                [
                  {"key":"agent","type":"agent","config":{"agentId":"%s","inputTemplate":"%s"}},
                  {"key":"out","type":"output","config":{"outputTemplate":{"answer":"{{agent.output}}"}}}
                ]
                """.formatted(agentId, inputTemplate);
    }

    private static String simpleEdges() {
        return "[{\"source\":\"agent\",\"target\":\"out\"}]";
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        }
    }
}
