// Recherche texte dans OpenFoodFacts (produits du commerce), appelée par l'appli
// quand la base Tatanka trouve peu de résultats. Aucune clé ni secret nécessaire.
const FIELDS = 'product_name,product_name_fr,brands,nutriments,serving_quantity,serving_size';

export default async function handler(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 80);
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (q.length < 2) return res.status(400).json({ error: 'Missing query' });

  const url = 'https://fr.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1'
    + '&page_size=24&sort_by=unique_scans_n&fields=' + FIELDS
    + '&search_terms=' + encodeURIComponent(q);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'TatankaNutrition/1.0 (https://tatakanutrition.vercel.app)', 'Accept': 'application/json' }
    });
    if (!r.ok) return res.status(200).json({ products: [] });
    const data = await r.json();
    // On ne garde que les produits avec des valeurs nutritionnelles utilisables
    const products = (data.products || []).filter(p => {
      const n = p.nutriments || {};
      const kcal = n['energy-kcal_100g'] || (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0);
      return (p.product_name_fr || p.product_name) && kcal > 0 && kcal < 950
        && n.proteins_100g != null && n.carbohydrates_100g != null && n.fat_100g != null;
    }).slice(0, 12);
    // Cache court côté Vercel : mêmes recherches = réponse instantanée
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ products });
  } catch (e) {
    return res.status(200).json({ products: [] });
  } finally {
    clearTimeout(timer);
  }
}
