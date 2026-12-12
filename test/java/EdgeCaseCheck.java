import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import csp.BacktrackSolver;
import csp.DomainSizeVariableHeuristic;
import csp.HeuristicMACSolver;
import csp.NbConstraintsVariableHeuristic;
import csp.ValueHeuristic;
import representation.Constraint;
import representation.DifferenceConstraint;
import representation.UnaryConstraint;
import representation.Variable;

/**
 * Small cases that the N-Queens boards don't reach, for
 * test/java-cross-check.test.js. Prints one "<check> <result>" line each.
 */
public class EdgeCaseCheck {

	static Set<Object> domain(Object... values) {
		return new LinkedHashSet<>(Arrays.asList(values));
	}

	public static void main(String[] args) {
		// Two variables whose only value is 1000, held in different Integer
		// objects: they are equal, so x != y cannot be satisfied.
		Variable x = new Variable("x", domain(Integer.valueOf(1000)));
		Variable y = new Variable("y", domain(Integer.valueOf(1000)));
		Set<Constraint> differ = new HashSet<>(Arrays.asList(new DifferenceConstraint(x, y)));
		Map<Variable, Object> same = new HashMap<>();
		same.put(x, Integer.valueOf(1000));
		same.put(y, Integer.valueOf(1000));
		System.out.println("difference-of-equal-values " + new DifferenceConstraint(x, y).isSatisfiedBy(same));
		System.out.println("backtrack-equal-values " + new BacktrackSolver(new LinkedHashSet<>(Arrays.asList(x, y)), differ).solve());

		// A variable with no constraints at all must still be picked.
		Variable free = new Variable("free", domain(1, 2));
		Set<Variable> only = new HashSet<>(Arrays.asList(free));
		Map<Variable, Set<Object>> domains = new HashMap<>();
		domains.put(free, domain(1, 2));
		Variable mostConstrained = new NbConstraintsVariableHeuristic(new HashSet<>(), true).best(only, domains);
		Variable leastConstrained = new NbConstraintsVariableHeuristic(new HashSet<>(), false).best(only, domains);
		System.out.println("most-constraints-picks " + (mostConstrained == null ? "nothing" : mostConstrained.getName()));
		System.out.println("fewest-constraints-picks " + (leastConstrained == null ? "nothing" : leastConstrained.getName()));
		Variable largest = new DomainSizeVariableHeuristic(true).best(only, domains);
		System.out.println("largest-domain-picks " + (largest == null ? "nothing" : largest.getName()));

		ValueHeuristic inOrder = (variable, values) -> new java.util.ArrayList<>(values);
		String solved;
		try {
			Map<Variable, Object> s = new HeuristicMACSolver(new LinkedHashSet<>(Arrays.asList(free)), new HashSet<>(),
					new NbConstraintsVariableHeuristic(new HashSet<>(), true), inOrder).solve();
			solved = s == null ? "none" : "free=" + s.get(free);
		} catch (RuntimeException e) {
			solved = "crashed:" + e.getClass().getSimpleName();
		}
		System.out.println("heuristic-mac-unconstrained " + solved);

		// HeuristicMACSolver must leave the variables' own domains alone, even
		// when a unary constraint prunes the search domains.
		Variable a = new Variable("a", domain(0, 1, 2));
		Variable b = new Variable("b", domain(0, 1, 2));
		List<Variable> pair = Arrays.asList(a, b);
		Set<Constraint> one = new HashSet<>(Arrays.asList(new DifferenceConstraint(a, b), new UnaryConstraint(a, domain(0))));
		new HeuristicMACSolver(new LinkedHashSet<>(pair), one, new DomainSizeVariableHeuristic(false), inOrder).solve();
		System.out.println("domains-after-solve " + a.getDomain().size() + "," + b.getDomain().size());
	}
}
