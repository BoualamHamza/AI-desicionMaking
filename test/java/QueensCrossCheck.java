import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import csp.BacktrackSolver;
import csp.DomainSizeVariableHeuristic;
import csp.HeuristicMACSolver;
import csp.MACSolver;
import csp.ValueHeuristic;
import representation.Constraint;
import representation.DifferenceConstraint;
import representation.UnaryConstraint;
import representation.Variable;

/**
 * Runs the Java CSP solvers on N-Queens boards so test/java-cross-check.test.js
 * can compare them with the JavaScript ports in visualizers/js/csp-solvers.js.
 *
 * Input: a text file of boards, each introduced by "board <name>" and written
 * with . free, Q pinned queen, x blocked square.
 * Output: one line per board and solver, "<name> <solver> none" or
 * "<name> <solver> <row of Q1> <row of Q2> ..." with 0-based rows.
 *
 * Variables and domains are LinkedHashSets in column and row order, so
 * BacktrackSolver and MACSolver search in the same order as the ports.
 */
public class QueensCrossCheck {

	/** Queens in columns ca and cb are not on one diagonal. */
	static class Diagonal implements Constraint {
		final Variable a, b;
		final int ca, cb;

		Diagonal(Variable a, int ca, Variable b, int cb) {
			this.a = a;
			this.ca = ca;
			this.b = b;
			this.cb = cb;
		}

		public Set<Variable> getScope() {
			return new HashSet<>(Arrays.asList(a, b));
		}

		public boolean isSatisfiedBy(Map<Variable, Object> values) {
			int ra = (Integer) values.get(a);
			int rb = (Integer) values.get(b);
			return Math.abs(ra - rb) != Math.abs(ca - cb);
		}
	}

	/** Values in domain order; RandomValueHeuristic returns no values at all. */
	static class InOrder implements ValueHeuristic {
		public List<Object> ordering(Variable variable, Set<Object> domain) {
			return new ArrayList<>(domain);
		}
	}

	static List<Variable> vars;
	static Set<Constraint> constraints;

	// Solvers can change the variables' domains, so each run gets fresh ones.
	static void build(List<String> rows) {
		int n = rows.size();
		vars = new ArrayList<>();
		constraints = new HashSet<>();
		for (int c = 0; c < n; c++) {
			Set<Object> domain = new LinkedHashSet<>();
			for (int r = 0; r < n; r++) domain.add(r);
			vars.add(new Variable("Q" + c, domain));
		}
		for (int i = 0; i < n; i++) {
			for (int j = i + 1; j < n; j++) {
				constraints.add(new DifferenceConstraint(vars.get(i), vars.get(j)));
				constraints.add(new Diagonal(vars.get(i), i, vars.get(j), j));
			}
		}
		for (int c = 0; c < n; c++) {
			int pin = -1;
			Set<Object> allowed = new LinkedHashSet<>();
			for (int r = 0; r < n; r++) if (rows.get(r).charAt(c) == 'Q') pin = r;
			for (int r = 0; r < n; r++) {
				if ((pin < 0 || pin == r) && rows.get(r).charAt(c) != 'x') allowed.add(r);
			}
			if (allowed.size() < n) constraints.add(new UnaryConstraint(vars.get(c), allowed));
		}
	}

	static void report(String board, String solver, Map<Variable, Object> solution) {
		StringBuilder line = new StringBuilder(board + " " + solver);
		if (solution == null) line.append(" none");
		else for (Variable v : vars) line.append(' ').append(solution.get(v));
		System.out.println(line);
	}

	static void run(String name, List<String> rows) {
		build(rows);
		report(name, "backtrack", new BacktrackSolver(new LinkedHashSet<>(vars), constraints).solve());
		build(rows);
		report(name, "macAsWritten", new MACSolver(new LinkedHashSet<>(vars), constraints).solve());
		build(rows);
		report(name, "heuristicMac", new HeuristicMACSolver(new LinkedHashSet<>(vars), constraints,
				new DomainSizeVariableHeuristic(false), new InOrder()).solve());
	}

	public static void main(String[] args) throws Exception {
		String name = null;
		List<String> rows = new ArrayList<>();
		for (String raw : Files.readAllLines(Paths.get(args[0]))) {
			String line = raw.trim();
			if (line.startsWith("board ")) {
				if (name != null) run(name, rows);
				name = line.substring(6).trim();
				rows = new ArrayList<>();
			} else if (!line.isEmpty()) {
				rows.add(line);
			}
		}
		if (name != null) run(name, rows);
	}
}
