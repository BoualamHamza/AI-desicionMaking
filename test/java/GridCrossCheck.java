import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import planning.AStarPlanner;
import planning.Action;
import planning.BFSPlanner;
import planning.BasicAction;
import planning.BasicGoal;
import planning.DFSPlanner;
import planning.DijkstraPlanner;
import planning.Goal;
import planning.Heuristic;
import representation.Variable;

/**
 * Runs the Java planners on grid maps so test/java-cross-check.test.js can
 * compare them with the JavaScript ports in visualizers/js/planners.js.
 *
 * Input: a text file of maps, each introduced by "grid <name>" and written
 * with . ground (cost 1), ~ mud (cost 5), # wall, S start, G goal.
 * Output: one line per map and planner, "<name> <planner> none" or
 * "<name> <planner> found <steps> <cost>" (or "invalid" if the plan does
 * not lead from S to G).
 */
public class GridCrossCheck {

	public static void main(String[] args) throws Exception {
		String name = null;
		List<String> rows = new ArrayList<>();
		for (String raw : Files.readAllLines(Paths.get(args[0]))) {
			String line = raw.trim();
			if (line.startsWith("grid ")) {
				if (name != null) run(name, rows);
				name = line.substring(5).trim();
				rows = new ArrayList<>();
			} else if (!line.isEmpty()) {
				rows.add(line);
			}
		}
		if (name != null) run(name, rows);
	}

	static void run(String name, List<String> rows) {
		int height = rows.size();
		int width = rows.get(0).length();
		char[] cells = new char[width * height];
		int start = -1;
		int goal = -1;
		for (int y = 0; y < height; y++) {
			for (int x = 0; x < width; x++) {
				char c = rows.get(y).charAt(x);
				cells[y * width + x] = c;
				if (c == 'S') start = y * width + x;
				if (c == 'G') goal = y * width + x;
			}
		}

		Set<Object> domain = new HashSet<>();
		for (int i = 0; i < cells.length; i++) domain.add(i);
		Variable pos = new Variable("pos", domain);

		int[][] moves = { { 0, -1 }, { 1, 0 }, { 0, 1 }, { -1, 0 } };
		Set<Action> actions = new HashSet<>();
		for (int i = 0; i < cells.length; i++) {
			if (cells[i] == '#') continue;
			int x = i % width;
			int y = i / width;
			for (int[] m : moves) {
				int nx = x + m[0];
				int ny = y + m[1];
				if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
				int n = ny * width + nx;
				if (cells[n] == '#') continue;
				Map<Variable, Object> pre = new HashMap<>();
				pre.put(pos, i);
				Map<Variable, Object> eff = new HashMap<>();
				eff.put(pos, n);
				actions.add(new BasicAction(pre, eff, cells[n] == '~' ? 5 : 1));
			}
		}

		Map<Variable, Object> init = new HashMap<>();
		init.put(pos, start);
		Map<Variable, Object> target = new HashMap<>();
		target.put(pos, goal);
		Goal g = new BasicGoal(target);

		report(name, "bfs", new BFSPlanner(init, actions, g).plan(), init, g);
		report(name, "dfs", new DFSPlanner(init, actions, g).plan(), init, g);
		report(name, "dijkstra", new DijkstraPlanner(init, actions, g).plan(), init, g);
		for (int w : new int[] { 0, 1, 5 }) {
			report(name, "astar" + w, new AStarPlanner(init, actions, g, manhattan(pos, goal, width, w)).plan(), init, g);
		}
	}

	static Heuristic manhattan(Variable pos, int goal, int width, int weight) {
		int gx = goal % width;
		int gy = goal / width;
		return state -> {
			int s = (Integer) state.get(pos);
			return weight * (Math.abs(s % width - gx) + Math.abs(s / width - gy));
		};
	}

	static void report(String grid, String planner, List<Action> plan, Map<Variable, Object> init, Goal goal) {
		if (plan == null) {
			System.out.println(grid + " " + planner + " none");
			return;
		}
		Map<Variable, Object> state = init;
		int cost = 0;
		for (Action a : plan) {
			if (!a.isApplicable(state)) {
				System.out.println(grid + " " + planner + " invalid");
				return;
			}
			state = a.successor(state);
			cost += a.getCost();
		}
		if (!goal.isSatisfiedBy(state)) {
			System.out.println(grid + " " + planner + " invalid");
			return;
		}
		System.out.println(grid + " " + planner + " found " + plan.size() + " " + cost);
	}
}
