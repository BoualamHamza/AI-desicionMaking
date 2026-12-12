# AI Algorithms Showcase

This repository contains a comprehensive Java implementation of fundamental AI algorithms with an interactive web-based showcase UI.

## 🎯 Overview

This project demonstrates three core areas of Artificial Intelligence:

1. **Constraint Satisfaction Problems (CSP)** - Solving complex constraint-based problems
2. **Automated Planning** - Finding optimal action sequences to achieve goals
3. **Data Mining** - Discovering patterns and association rules in data

## 🏗️ Architecture

The codebase is organized into four main packages:

### 📦 `representation/`
Core data structures and abstractions:
- `Variable` - Flexible variable representation with domains
- `BooleanVariable` - Specialized boolean variables
- `Constraint` - Abstract constraint interface
- `UnaryConstraint` - Single variable constraints
- `DifferenceConstraint` - Binary difference constraints
- `Implication` - Logical implication constraints

### 🔧 `csp/` (Constraint Satisfaction Problems)
Complete CSP solving framework:
- `AbstractSolver` - Base solver with consistency checking
- `BacktrackSolver` - Systematic search with backtracking
- `MACSolver` - Maintaining Arc Consistency solver
- `HeuristicMACSolver` - Enhanced with variable/value heuristics
- `ArcConsistency` - AC-1 algorithm implementation
- Variable heuristics: `DomainSizeVariableHeuristic`, `NbConstraintsVariableHeuristic`
- Value heuristics: `RandomValueHeuristic`

### 🗺️ `planning/`
Automated planning with multiple search algorithms:
- `Planner` - Abstract planning interface
- `BFSPlanner` - Breadth-first search (guarantees optimality)
- `DFSPlanner` - Depth-first search (memory efficient)
- `AStarPlanner` - A* search with admissible heuristics
- `DijkstraPlanner` - Shortest path planning
- `BasicAction` - Precondition-effect based actions
- `BasicGoal` - Goal state specifications

### 📊 `datamining/`
Association rule mining implementation:
- `Apriori` - Efficient frequent itemset mining
- `BruteForceAssociationRuleMiner` - Complete search for small datasets
- `AbstractAssociationRuleMiner` - Base rule mining framework
- `BooleanDatabase` - Transaction-based data representation
- `Itemset` - Frequent itemset representation
- `AssociationRule` - Rule with confidence and support

## 🚀 Getting Started

### Prerequisites
- Java 8 or higher
- Web browser (for the showcase UI)

### Running the Java Implementation

1. **Compile the code:**
   ```bash
   javac -d bin src/**/*.java
   ```

2. **Run the main test suite:**
   ```bash
   java -cp bin representation.Main
   ```

3. **Expected output:**
   ```
   All tests OK
   ```

### Using the Web Showcase

1. **Open the showcase:**
   ```bash
   # Simply open index.html in your web browser
   # Or serve it using a local server:
   python -m http.server 8000
   # Then visit http://localhost:8000
   ```

2. **Start from the home page:** it introduces each topic (the question it answers, how each algorithm works and what it guarantees, the key terms, and an exercise to try first) and links to its visualizer:

   #### 🔧 Constraint Satisfaction
   - Opens the N-Queens visualizer (`visualizers/queens.html`)
   - Pick a board size (4 to 10) or a preset, and pin or block squares (unary constraints)
   - Run Backtracking, MAC, MAC with smallest-domain-first, and `MACSolver` as written side by side, and step, play or scrub through each search
   - See pruned rows, clashes and backtracks on the board, and compare assignments tried with constraint checks
   - The solvers are JavaScript ports of `src/csp`, checked against the Java code by `npm test`

   #### 🗺️ Automated Planning
   - Opens the planning visualizer (`visualizers/planning.html`)
   - Draw walls and mud on a grid, or load a preset map (mud pond, dead end, maze…)
   - Run BFS, DFS, Dijkstra and A* side by side (2 or 4 at once) and step, play or scrub through each search
   - Tune A*'s heuristic weight to see what an overestimating heuristic does
   - The planners are JavaScript ports of `src/planning`, checked against the Java code by `npm test`

   #### 📊 Data Mining
   - Opens the Apriori visualizer (`visualizers/apriori.html`)
   - Edit a grid of baskets (up to 6 items and 16 baskets) or load a preset, and set the minimum support in baskets
   - Watch Apriori join, prune and count candidates on the itemset lattice, next to a miner that counts every itemset
   - Read the association rules with their support and confidence, filtered by a minimum confidence
   - Apriori is a JavaScript port of `src/datamining/Apriori.java`, checked against the Java code by `npm test`

## 🎨 Features of the Showcase UI

### Home page (`index.html`)
- One section per topic: the question it answers, each algorithm's idea and guarantee, the words you'll meet, and an exercise to try first
- The pictures on the cards are drawn by the same code the visualizers run

### Visualizers (`visualizers/`)
- The algorithms run for real, as JavaScript ports of `src/`, checked against the Java code by `npm test`
- Two or more algorithms side by side on the same problem, with play, step, scrub and speed controls
- A plain-language explanation of every step, a guess-first prompt, and result bars
- Editable problems (walls and mud, pinned and blocked squares, baskets), presets, undo, and settings kept in the browser
- Work at desktop, pane and phone widths, in light and dark themes, and straight from disk with no build step

## 🔬 Algorithm Details

### Constraint Satisfaction Problems

**Backtracking Solver:**
- Systematic depth-first search
- Checks the constraints after each assignment (no propagation)
- Chronological backtracking

**MAC Solver (Maintaining Arc Consistency):**
- Meant to enforce arc consistency after each assignment, so dead branches are cut before they are explored
- Tries far fewer assignments than backtracking, at the cost of more constraint checks

**Heuristic MAC:**
- Combines MAC with variable ordering (domain size or number of constraints) and a value ordering

**Known issues in `src/csp`** (the N-Queens visualizer shows their effect):
- `ArcConsistency.ac1` revises each variable's own `getDomain()` instead of the domains it is given, so in `MACSolver` the search never sees the pruning, and the variables' domains are changed permanently.
- `MACSolver` and `HeuristicMACSolver` don't narrow the assigned variable's domain to its value, so arc consistency has nothing to propagate. In practice `MACSolver` searches like backtracking.
- `RandomValueHeuristic.ordering` iterates over its own empty list instead of the domain, so it returns no values and `HeuristicMACSolver` with it finds no solution.

### Automated Planning

**Breadth-First Search:**
- Finds the plan with the fewest actions (it ignores action costs)
- Complete but may be memory intensive
- Best for small to medium problems

**Depth-First Search:**
- Memory efficient for deep problems
- May not find optimal solution
- Good for exploring solution space

**A* Search:**
- Optimal search with admissible heuristics
- Balances completeness and efficiency
- Best for problems with good heuristics

**Dijkstra:**
- Finds the cheapest plan
- `DijkstraPlanner` settles every reachable state before picking the cheapest goal
- Efficient for graph-based domains

### Data Mining

**Apriori Algorithm:**
- Counts single items, then joins frequent itemsets of size k that share their first k − 1 items into candidates of size k + 1
- Uses the downward closure property: a candidate with an infrequent subset is pruned without being counted

**Association Rules:**
- For every frequent itemset Z and non-empty proper subset X, the rule X → Z \ X with support(Z) and confidence support(Z) / support(X)
- Kept when the confidence reaches the minimum

**Known issue in `src/datamining`:** `BruteForceAssociationRuleMiner.extract` takes a premise's conclusion to be the last candidate premise in `HashSet` order that shares no item with it, instead of the rest of the itemset. For itemsets of three or more items, some rules get a smaller conclusion and the larger itemset's frequency, some real rules are missing, and some rules appear twice. `Apriori` itself is correct.

## 🧪 Testing

`representation.Main` runs a console demo of the core classes:

```bash
java -cp bin representation.Main
```

The visualizers have their own tests (Node.js 18 or later; the cross-check also needs a JDK):

```bash
npm test
```

- `test/planners.test.js` checks the JavaScript planners on preset, maze and random maps: every plan is legal, BFS finds the fewest steps, and Dijkstra and A* (with an admissible heuristic) find the cheapest plan.
- `test/csp-solvers.test.js` checks the JavaScript CSP solvers on N-Queens boards against a brute-force reference: each finds a solution exactly when one exists, backtracking returns the first one in row order, and MAC never tries a clashing queen.
- `test/miners.test.js` checks the JavaScript miners on basket datasets against a direct count of every itemset: both find exactly the frequent itemsets, Apriori prunes only candidates with an infrequent subset, and the rules cover every split with the right confidence.
- `test/java-cross-check.test.js` compiles `src/` and runs the Java code on the same problems through `test/java/GridCrossCheck.java`, `test/java/QueensCrossCheck.java` and `test/java/DataMiningCrossCheck.java`. Planners must agree on whether a plan exists and on its length or cost; `BacktrackSolver` and `MACSolver` must return exactly the same solution as their ports; `Apriori` must find exactly the same frequent itemsets and frequencies, and the two-item rules must match. It is skipped when `javac` is not installed.

## 📈 Performance Characteristics

### CSP Solvers
- **Backtracking:** O(d^n) worst case, where d is domain size, n is variables
- **MAC:** Significantly reduces search space through constraint propagation
- **Heuristic MAC:** Further optimization through intelligent variable ordering

### Planning Algorithms
- **BFS:** O(b^d) time and space, where b is branching factor, d is depth
- **DFS:** O(b^d) time, O(d) space
- **A*:** O(b^d) time, but typically much better with good heuristics
- **Dijkstra:** O((V + E) log V) for graph-based planning

### Data Mining
- **Apriori:** O(2^n) worst case, but much better in practice
- **Association Rules:** O(n²) for rule generation from frequent itemsets

## 🔧 Extending the Implementation

### Adding New CSP Solvers
1. Extend `AbstractSolver`
2. Implement the `solve()` method
3. To show it in the visualizer, port it to `visualizers/js/csp-solvers.js` as a generator that yields a frame per step, and add it to `test/java/QueensCrossCheck.java` so `npm test` compares the two

### Adding New Planning Algorithms
1. Implement the `Planner` interface
2. Define your search strategy
3. To show it in the visualizer, port it to `visualizers/js/planners.js` as a generator that yields a frame per step, and add it to `test/java/GridCrossCheck.java` so `npm test` compares the two

### Adding New Data Mining Algorithms
1. Extend `AbstractItemsetMiner` or `AbstractAssociationRuleMiner`
2. Implement the mining logic
3. To show it in the visualizer, port it to `visualizers/js/miners.js` as a generator that yields a frame per step, and add it to `test/java/DataMiningCrossCheck.java` so `npm test` compares the two

## 🤝 Contributing

This implementation serves as an educational foundation for AI algorithms. Contributions are welcome:

1. **Bug fixes** and performance improvements
2. **New algorithms** and heuristics
3. **Enhanced UI** features and visualizations
4. **Additional test cases** and examples
5. **Documentation** improvements

## 📚 Educational Resources

This implementation is designed to complement AI courses and self-study:

- **Constraint Satisfaction:** Russell & Norvig Chapter 6
- **Automated Planning:** Russell & Norvig Chapter 11
- **Data Mining:** Han & Kamber Chapter 6

## 🎓 Learning Outcomes

After exploring this showcase, you should understand:

1. **How CSP solvers work** and when to use each approach
2. **Planning algorithm trade-offs** between optimality and efficiency
3. **Association rule mining** principles and applications
4. **Algorithm design patterns** for AI problems
5. **Performance analysis** and optimization techniques

## 📄 License

This project is provided for educational purposes. Feel free to use, modify, and distribute for learning and research.

---

**Happy exploring! 🚀**

*This showcase demonstrates the power and elegance of fundamental AI algorithms through interactive experimentation.*