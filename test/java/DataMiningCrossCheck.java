import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import datamining.Apriori;
import datamining.AssociationRule;
import datamining.BooleanDatabase;
import datamining.BruteForceAssociationRuleMiner;
import datamining.Itemset;
import representation.BooleanVariable;

/**
 * Runs the Java data-mining code on basket datasets so
 * test/java-cross-check.test.js can compare it with visualizers/js/miners.js.
 *
 * Input: a text file of datasets, each introduced by
 * "dataset <name> <min support counts, comma-separated>", then a line
 * "items: a, b, c", then one basket per line ("-" for an empty basket).
 * Output, for each dataset and minimum support count k (Java's
 * minFrequency is k / number of baskets):
 *   "<name> <k> itemset <a+b+c> <frequency>"   from Apriori.extract
 *   "<name> <k> rule <a+b> <c> <frequency> <confidence>"
 *                                  from BruteForceAssociationRuleMiner.extract
 *                                  with a minimum confidence of 0
 * Item names in an itemset are sorted and joined with "+".
 */
public class DataMiningCrossCheck {

	static String join(Set<BooleanVariable> items) {
		List<String> names = new ArrayList<>();
		for (BooleanVariable v : items) names.add(v.getName());
		Collections.sort(names);
		return String.join("+", names);
	}

	static void run(String name, int[] mins, List<String> lines) {
		Map<String, BooleanVariable> vars = new LinkedHashMap<>();
		for (String item : lines.get(0).substring(6).split(",")) vars.put(item.trim(), new BooleanVariable(item.trim()));
		BooleanDatabase db = new BooleanDatabase(new LinkedHashSet<>(vars.values()));
		for (String line : lines.subList(1, lines.size())) {
			Set<BooleanVariable> basket = new HashSet<>();
			if (!line.equals("-")) for (String item : line.split(",")) basket.add(vars.get(item.trim()));
			db.add(basket);
		}
		int baskets = lines.size() - 1;
		for (int k : mins) {
			float minFrequency = (float) k / baskets;
			for (Itemset s : new Apriori(db).extract(minFrequency)) {
				System.out.println(name + " " + k + " itemset " + join(s.getItems()) + " " + s.getFrequency());
			}
			for (AssociationRule r : new BruteForceAssociationRuleMiner(db).extract(minFrequency, 0f)) {
				System.out.println(name + " " + k + " rule " + join(r.getPremise()) + " " + join(r.getConclusion()) + " " + r.getFrequency() + " " + r.getConfidence());
			}
		}
	}

	public static void main(String[] args) throws Exception {
		String name = null;
		int[] mins = null;
		List<String> lines = new ArrayList<>();
		for (String raw : Files.readAllLines(Paths.get(args[0]))) {
			String line = raw.trim();
			if (line.startsWith("dataset ")) {
				if (name != null) run(name, mins, lines);
				String[] parts = line.split("\\s+");
				name = parts[1];
				String[] ks = parts[2].split(",");
				mins = new int[ks.length];
				for (int i = 0; i < ks.length; i++) mins[i] = Integer.parseInt(ks[i]);
				lines = new ArrayList<>();
			} else if (!line.isEmpty()) {
				lines.add(line);
			}
		}
		if (name != null) run(name, mins, lines);
	}
}
