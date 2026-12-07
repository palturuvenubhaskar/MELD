package com.meld.execution;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Deterministic backoff math (ROADMAP.md M9). The worker tests cover the
 * queue interaction; this covers the exponent and cap without waiting.
 */
class RetryBackoffTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void computesExponentialDelayAndCapsIt() throws Exception {
        JsonNode policy = mapper.readTree("""
                {"initialDelaySeconds":5,"backoffMultiplier":2,"maxDelaySeconds":60}
                """);

        assertThat(ExecutionWorker.retryDelaySeconds(policy, 1)).isEqualTo(5);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 2)).isEqualTo(10);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 3)).isEqualTo(20);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 4)).isEqualTo(40);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 5)).isEqualTo(60);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 9)).isEqualTo(60);
    }

    @Test
    void aMultiplierOfOneKeepsAConstantDelay() throws Exception {
        JsonNode policy = mapper.readTree("""
                {"initialDelaySeconds":3,"backoffMultiplier":1,"maxDelaySeconds":60}
                """);

        assertThat(ExecutionWorker.retryDelaySeconds(policy, 1)).isEqualTo(3);
        assertThat(ExecutionWorker.retryDelaySeconds(policy, 7)).isEqualTo(3);
    }
}
