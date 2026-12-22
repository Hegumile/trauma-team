export const termKey = term => term.trim().normalize().toLowerCase();

// Match literal terms, including punctuation, preferring the longest at each position.
export function dialogueParts({ text, terms = [] }) {
  const entries = new Map(terms.map(entry => [termKey(entry.term), entry]));
  if (!entries.size) return [text];
  const words = [...entries.keys()].sort((a, b) => b.length - a.length)
    .map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp("(?<![\\p{L}\\p{N}_])(" + words.join("|") + ")(?![\\p{L}\\p{N}_])", "giu");
  return text.normalize().split(pattern).map((part, index) => {
    const entry = index % 2 && entries.get(termKey(part));
    return entry ? { text: part, entry } : part;
  });
}

export function validateTerms(scene) {
  if (scene.terms === undefined) return;
  const invalid = () => new Error("Vérifiez le lexique de « " + scene.id + " ». Chaque terme doit apparaître dans le dialogue et avoir une définition.");
  if (!Array.isArray(scene.terms) || scene.terms.some(entry =>
    typeof entry?.term !== "string" || !entry.term.trim() ||
    typeof entry.definition !== "string" || !entry.definition.trim())) throw invalid();
  const matched = new Set(dialogueParts(scene).map(part => part.entry).filter(Boolean));
  if (matched.size !== scene.terms.length) throw invalid();
}

export function discoverTerms(run) {
  if (run.phase !== "novel") return;
  const scene = run.campaign.nodes.find(item => item.id === run.node);
  if (!scene?.terms?.length) return;
  const known = run.lexicon ??= [];
  const keys = new Set(known.map(entry => termKey(entry.term)));
  for (const { entry } of dialogueParts(scene)) {
    if (!entry || keys.has(termKey(entry.term))) continue;
    keys.add(termKey(entry.term));
    known.push({ term: entry.term, definition: entry.definition });
  }
}
