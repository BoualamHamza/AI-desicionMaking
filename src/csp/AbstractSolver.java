package csp;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

import representation.Constraint;
import representation.Variable;

public abstract class AbstractSolver implements Solver {
	
	private Set <Variable> variables; 
	private Set <Constraint> constraintes;
	
	public AbstractSolver(Set <Variable> variables, Set <Constraint> constraintes){
		this.variables = variables;
		this.constraintes = constraintes;
	}

	public Set<Variable> getVariables() {
		return variables;
	}

	public Set<Constraint> getConstraintes() {
		return constraintes;
	}

	@Override
	public Map<Variable, Object> solve() {
		// TODO Auto-generated method stub
		return null;
	}
	
	/**
	 * Copie des domaines dans laquelle le domaine de la variable affectée est réduit à sa valeur.
	 * MAC travaille sur cette copie pour la suite de la recherche : ce que la cohérence d'arc
	 * en retire est oublié si la valeur échoue.
	 * @param domains Map<Variable, Set<Object>> les domaines courants
	 * @param variable la variable affectée
	 * @param value sa valeur
	 * @return Map<Variable, Set<Object>> la copie
	 * **/
	protected static Map<Variable, Set<Object>> narrowed(Map<Variable, Set<Object>> domains, Variable variable, Object value) {
		Map<Variable, Set<Object>> copy = new HashMap<>();
		for (Map.Entry<Variable, Set<Object>> entry : domains.entrySet()) {
			copy.put(entry.getKey(), new HashSet<>(entry.getValue()));
		}
		Set<Object> only = new HashSet<>();
		only.add(value);
		copy.put(variable, only);
		return copy;
	}

	/**
	 * cette méthode prend en argument une affectation partielle des variables, et retourne un booléen indiquant
	 * si cette affectation satisfait toutes les contraintes qui portent sur des variables instanciées dans l’affectation
	 * @param partialInstantiation Map<Variable ,Object>
	 * @return boolean 
	 * **/
	public boolean isConsistent(Map<Variable , Object> partialInstantiation) {
		for(Constraint c : constraintes ) {
			if(partialInstantiation.keySet().containsAll(c.getScope())) {
				if(! c.isSatisfiedBy(partialInstantiation)) {
					return false;
				}
			}
		}
		
		return true;
	}
}
