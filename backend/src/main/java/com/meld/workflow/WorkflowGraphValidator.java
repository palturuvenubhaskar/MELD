package com.meld.workflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.meld.common.exception.ApiException;
import org.springframework.http.HttpStatus;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Graph rules for versioned workflows (ROADMAP.md M6, M9; TEST.md TC-012/TC-013).
 *
 * <p>The engine still executes one active path at a time. Edges leaving a
 * {@code condition} node are labelled with the branch they represent
 * ({@code true} or {@code false}); every other node has at most one outgoing
 * edge. The graph must have exactly one start node, every node must be
 * reachable, and there must be no cycles. Unselected branches are never
 * executed and are not marked as skipped.
 */
final class WorkflowGraphValidator {

    private WorkflowGraphValidator() {}

    static void validate(List<WorkflowDtos.NodeInput> nodes, List<WorkflowDtos.EdgeInput> edges) {
        if (nodes == null || nodes.isEmpty()) {
            throw invalid("A workflow version needs at least one node");
        }

        Map<String, String> types = new HashMap<>();
        for (WorkflowDtos.NodeInput node : nodes) {
            String key = node.key();
            if (types.putIfAbsent(key, node.type().trim().toLowerCase()) != null) {
                throw invalid("Duplicate node key: " + key);
            }
        }

        List<WorkflowDtos.EdgeInput> safeEdges = edges == null ? List.of() : edges;
        Map<String, List<WorkflowDtos.EdgeInput>> outgoing = new HashMap<>();
        Set<String> targets = new HashSet<>();
        Set<String> seenEdges = new HashSet<>();
        for (WorkflowDtos.EdgeInput edge : safeEdges) {
            if (!types.containsKey(edge.source()) || !types.containsKey(edge.target())) {
                throw invalid("Edge references a missing node: " + edge.source() + " -> " + edge.target());
            }
            if (edge.source().equals(edge.target())) {
                throw invalid("A node cannot connect to itself: " + edge.source());
            }
            if (!seenEdges.add(edge.source() + "\u0000" + edge.target())) {
                throw invalid("Duplicate edge: " + edge.source() + " -> " + edge.target());
            }
            outgoing.computeIfAbsent(edge.source(), ignored -> new ArrayList<>()).add(edge);
            targets.add(edge.target());
        }

        for (Map.Entry<String, List<WorkflowDtos.EdgeInput>> entry : outgoing.entrySet()) {
            validateOutgoing(entry.getKey(), types.get(entry.getKey()), entry.getValue());
        }

        String start = null;
        for (String key : types.keySet()) {
            if (!targets.contains(key)) {
                if (start != null) {
                    throw invalid("A workflow needs exactly one start node; found '"
                            + start + "' and '" + key + "'");
                }
                start = key;
            }
        }
        if (start == null) {
            throw invalid("The workflow has a cycle and no start node");
        }

        Set<String> visited = new LinkedHashSet<>();
        walk(start, outgoing, visited);
        if (visited.size() != types.size()) {
            Set<String> unreachable = new LinkedHashSet<>(types.keySet());
            unreachable.removeAll(visited);
            throw invalid("Every node must be reachable from the start node; unreachable: " + unreachable);
        }

        // A node that is still on the recursion stack when revisited closes a cycle.
        detectCycle(types.keySet(), outgoing);
    }

    private static void validateOutgoing(String source, String type, List<WorkflowDtos.EdgeInput> edges) {
        if ("condition".equals(type)) {
            if (edges.size() > 2) {
                throw invalid("A condition node allows at most two outgoing edges (true and false); "
                        + "node '" + source + "' has " + edges.size());
            }
            Set<String> branches = new HashSet<>();
            for (WorkflowDtos.EdgeInput edge : edges) {
                String branch = branchOf(edge.condition());
                if (branch == null) {
                    throw invalid("An edge from condition node '" + source
                            + "' needs condition.branch set to \"true\" or \"false\"");
                }
                if (!branches.add(branch)) {
                    throw invalid("Condition node '" + source + "' has more than one '" + branch + "' branch");
                }
            }
            return;
        }
        if (edges.size() > 1) {
            throw invalid("Only a condition node may branch; node '" + source + "' has "
                    + edges.size() + " outgoing edges");
        }
        if (!edges.isEmpty() && branchOf(edges.getFirst().condition()) != null) {
            throw invalid("Only a condition node may have a conditional outgoing edge; node '"
                    + source + "' has one");
        }
    }

    private static String branchOf(JsonNode condition) {
        if (condition == null || !condition.isObject()) {
            return null;
        }
        JsonNode branch = condition.get("branch");
        if (branch == null || !branch.isTextual()) {
            return null;
        }
        String value = branch.asText().trim().toLowerCase();
        return ("true".equals(value) || "false".equals(value)) ? value : null;
    }

    private static void walk(String current, Map<String, List<WorkflowDtos.EdgeInput>> outgoing,
                             Set<String> visited) {
        if (!visited.add(current)) {
            return;
        }
        for (WorkflowDtos.EdgeInput edge : outgoing.getOrDefault(current, List.of())) {
            walk(edge.target(), outgoing, visited);
        }
    }

    private static void detectCycle(Set<String> keys, Map<String, List<WorkflowDtos.EdgeInput>> outgoing) {
        Set<String> done = new HashSet<>();
        Set<String> stack = new HashSet<>();
        for (String key : keys) {
            if (hasCycle(key, outgoing, done, stack)) {
                throw invalid("The workflow contains a cycle at node: " + key);
            }
        }
    }

    private static boolean hasCycle(String current, Map<String, List<WorkflowDtos.EdgeInput>> outgoing,
                                    Set<String> done, Set<String> stack) {
        if (stack.contains(current)) {
            return true;
        }
        if (!done.add(current)) {
            return false;
        }
        stack.add(current);
        for (WorkflowDtos.EdgeInput edge : outgoing.getOrDefault(current, List.of())) {
            if (hasCycle(edge.target(), outgoing, done, stack)) {
                return true;
            }
        }
        stack.remove(current);
        return false;
    }

    static ApiException invalid(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "WORKFLOW_INVALID", message);
    }
}
