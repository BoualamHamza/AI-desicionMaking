package representation;

import java.util.*;
import csp.*;
import planning.*;
import datamining.*;

public class Main {
	
	public static void main(String[] args) {
		System.out.println("🤖 AI Algorithms Showcase");
		System.out.println("========================\n");
		
		// Demonstrate core functionality
		demonstrateCSP();
		demonstratePlanning();
		demonstrateDataMining();
		
		System.out.println("\n✅ All demonstrations completed successfully!");
	}
	
	private static void demonstrateCSP() {
		System.out.println("🔧 Constraint Satisfaction Problems (CSP)");
		System.out.println("----------------------------------------");
		
		// Create variables
		Set<Object> domain = new HashSet<>(Arrays.asList(1, 2, 3, 4));
		Variable x1 = new Variable("X1", domain);
		Variable x2 = new Variable("X2", domain);
		Variable x3 = new Variable("X3", domain);
		
		Set<Variable> variables = new HashSet<>(Arrays.asList(x1, x2, x3));
		
		// Create constraints (X1 != X2, X2 != X3, X1 != X3)
		Set<Constraint> constraints = new HashSet<>();
		constraints.add(new DifferenceConstraint(x1, x2));
		constraints.add(new DifferenceConstraint(x2, x3));
		constraints.add(new DifferenceConstraint(x1, x3));
		
		System.out.println("Variables: " + variables.size());
		System.out.println("Constraints: " + constraints.size());
		System.out.println("Domain size: " + domain.size());
		
		// Test consistency checking
		AbstractSolver solver = new AbstractSolver(variables, constraints) {
			@Override
			public Map<Variable, Object> solve() {
				return null; // Not implemented for demo
			}
		};
		
		Map<Variable, Object> partialAssignment = new HashMap<>();
		partialAssignment.put(x1, 1);
		partialAssignment.put(x2, 2);
		
		boolean isConsistent = solver.isConsistent(partialAssignment);
		System.out.println("Partial assignment {X1=1, X2=2} is consistent: " + isConsistent);
		
		partialAssignment.put(x3, 1);
		isConsistent = solver.isConsistent(partialAssignment);
		System.out.println("Partial assignment {X1=1, X2=2, X3=1} is consistent: " + isConsistent);
		
		System.out.println();
	}
	
	private static void demonstratePlanning() {
		System.out.println("🗺️ Automated Planning");
		System.out.println("---------------------");
		
		// Create variables for a simple vacuum cleaner domain
		Set<Object> locationDomain = new HashSet<>(Arrays.asList("A", "B"));
		Set<Object> statusDomain = new HashSet<>(Arrays.asList("Clean", "Dirty"));
		
		Variable location = new Variable("Location", locationDomain);
		Variable statusA = new Variable("StatusA", statusDomain);
		Variable statusB = new Variable("StatusB", statusDomain);
		
		// Create actions
		Set<Action> actions = new HashSet<>();
		
		// Move action
		Map<Variable, Object> movePrecond = new HashMap<>();
		movePrecond.put(location, "A");
		
		Map<Variable, Object> moveEffect = new HashMap<>();
		moveEffect.put(location, "B");
		
		actions.add(new BasicAction(movePrecond, moveEffect, 1));
		
		// Suck action
		Map<Variable, Object> suckPrecond = new HashMap<>();
		suckPrecond.put(location, "A");
		suckPrecond.put(statusA, "Dirty");
		
		Map<Variable, Object> suckEffect = new HashMap<>();
		suckEffect.put(statusA, "Clean");
		
		actions.add(new BasicAction(suckPrecond, suckEffect, 1));
		
		System.out.println("Actions defined: " + actions.size());
		
		// Test action applicability
		Map<Variable, Object> state = new HashMap<>();
		state.put(location, "A");
		state.put(statusA, "Dirty");
		state.put(statusB, "Dirty");
		
		for (Action action : actions) {
			boolean applicable = action.isApplicable(state);
			System.out.println("Action " + action.getClass().getSimpleName() + " applicable: " + applicable);
		}
		
		System.out.println();
	}
	
	private static void demonstrateDataMining() {
		System.out.println("📊 Data Mining - Association Rules");
		System.out.println("----------------------------------");
		
		// Create boolean variables for items
		BooleanVariable bread = new BooleanVariable("Bread");
		BooleanVariable milk = new BooleanVariable("Milk");
		BooleanVariable butter = new BooleanVariable("Butter");
		BooleanVariable eggs = new BooleanVariable("Eggs");
		
		Set<BooleanVariable> items = new HashSet<>(Arrays.asList(bread, milk, butter, eggs));
		
		// Create sample transactions
		List<Set<BooleanVariable>> transactions = new ArrayList<>();
		
		// Transaction 1: bread, milk, butter
		Set<BooleanVariable> t1 = new HashSet<>(Arrays.asList(bread, milk, butter));
		transactions.add(t1);
		
		// Transaction 2: bread, milk, eggs
		Set<BooleanVariable> t2 = new HashSet<>(Arrays.asList(bread, milk, eggs));
		transactions.add(t2);
		
		// Transaction 3: milk, eggs, cheese
		Set<BooleanVariable> t3 = new HashSet<>(Arrays.asList(milk, eggs));
		transactions.add(t3);
		
		// Transaction 4: bread, butter, eggs
		Set<BooleanVariable> t4 = new HashSet<>(Arrays.asList(bread, butter, eggs));
		transactions.add(t4);
		
		// Transaction 5: milk, butter
		Set<BooleanVariable> t5 = new HashSet<>(Arrays.asList(milk, butter));
		transactions.add(t5);
		
		// Create boolean database
		BooleanDatabase database = new BooleanDatabase(items);
		for (Set<BooleanVariable> transaction : transactions) {
			database.add(transaction);
		}
		
		System.out.println("Items: " + items.size());
		System.out.println("Transactions: " + transactions.size());
		
		// Calculate frequency for {bread, milk}
		Set<BooleanVariable> itemset = new HashSet<>(Arrays.asList(bread, milk));
		float frequency = calculateFrequency(itemset, transactions);
		System.out.println("Frequency of {Bread, Milk}: " + String.format("%.2f", frequency * 100) + "%");
		
		// Calculate frequency for {milk}
		Set<BooleanVariable> milkOnly = new HashSet<>(Arrays.asList(milk));
		float milkFreq = calculateFrequency(milkOnly, transactions);
		System.out.println("Frequency of {Milk}: " + String.format("%.2f", milkFreq * 100) + "%");
		
		// Calculate confidence for Bread -> Milk
		float confidence = frequency / milkFreq;
		System.out.println("Confidence of Bread -> Milk: " + String.format("%.2f", confidence * 100) + "%");
		
		System.out.println();
	}
	
	private static float calculateFrequency(Set<BooleanVariable> itemset, List<Set<BooleanVariable>> transactions) {
		int count = 0;
		for (Set<BooleanVariable> transaction : transactions) {
			if (transaction.containsAll(itemset)) {
				count++;
			}
		}
		return (float) count / transactions.size();
	}
}
