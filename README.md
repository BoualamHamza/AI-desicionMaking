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

2. **Explore the three main sections:**

   #### 🔧 Constraint Satisfaction
   - Solve Sudoku puzzles, N-Queens problems, and map coloring
   - Compare different algorithms (Backtracking, MAC, Heuristic MAC)
   - Experiment with variable ordering heuristics

   #### 🗺️ Automated Planning
   - Test planning domains: Blocks World, Vacuum Cleaner, Logistics
   - Compare search algorithms: BFS, DFS, A*, Dijkstra
   - Define custom initial and goal states

   #### 📊 Data Mining
   - Analyze market basket data and web usage patterns
   - Discover frequent itemsets and association rules
   - Experiment with support and confidence thresholds
   - Input custom transaction datasets

## 🎨 Features of the Showcase UI

### Interactive Demonstrations
- **Real-time simulation** of algorithm execution
- **Performance metrics** (nodes explored, time taken, backtracks)
- **Visual results** with formatted output
- **Parameter tuning** for algorithm comparison

### Educational Value
- **Algorithm explanations** and use cases
- **Performance comparisons** between different approaches
- **Practical examples** from real-world domains
- **Interactive learning** through experimentation

### User Experience
- **Responsive design** that works on all devices
- **Intuitive interface** with clear sections
- **Pre-configured examples** for quick testing
- **Reset functionality** for easy experimentation

## 🔬 Algorithm Details

### Constraint Satisfaction Problems

**Backtracking Solver:**
- Systematic depth-first search
- Constraint propagation at each step
- Chronological backtracking

**MAC Solver (Maintaining Arc Consistency):**
- Enforces arc consistency during search
- Reduces search space significantly
- More efficient than basic backtracking

**Heuristic MAC:**
- Combines MAC with intelligent variable ordering
- Domain size and constraint count heuristics
- Random value ordering for diversity

### Automated Planning

**Breadth-First Search:**
- Guarantees optimal (shortest) plan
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
- Shortest path planning
- Optimal for cost-based planning
- Efficient for graph-based domains

### Data Mining

**Apriori Algorithm:**
- Efficient frequent itemset mining
- Uses downward closure property
- Generates candidate itemsets systematically

**Association Rules:**
- Confidence and support-based extraction
- Identifies meaningful relationships
- Supports custom minimum thresholds

## 🧪 Testing

The implementation includes comprehensive test coverage:

```bash
# Run all tests
java -cp bin representation.Main

# Individual test categories:
# - Variable and constraint tests
# - CSP solver tests
# - Planning algorithm tests
# - Data mining tests
```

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
3. Add appropriate tests

### Adding New Planning Algorithms
1. Implement the `Planner` interface
2. Define your search strategy
3. Add to the test suite

### Adding New Data Mining Algorithms
1. Extend `AbstractItemsetMiner` or `AbstractAssociationRuleMiner`
2. Implement the mining logic
3. Add performance tests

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