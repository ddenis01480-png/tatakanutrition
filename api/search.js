// Recherche texte dans OpenFoodFacts (produits du commerce), appelée par l'appli
// quand la base Tatanka trouve peu de résultats. Aucune clé ni secret nécessaire.
const FIELDS = 'product_name,product_name_fr,brands,nutriments,serving_quantity,serving_size';
const UA = 'TatankaNutrition/1.0 (https://tatakanutrition.vercel.app)';

async function getJson(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
    if (!r.ok) { console.log('OFF search HTTP', r.status, url.slice(0, 60)); return null; }
    return await r.json();
  } catch (e) {
    console.log('OFF search error', e.name, url.slice(0, 60));
    return null;
  } finally { clearTimeout(timer); }
}

function usable(p) {
  const n = p.nutriments || {};
  const kcal = n['energy-kcal_100g'] || (n['energy_100g'] ? n['energy_100g'] / 4.184 : 0);
  const name = p.product_name_fr || p.product_name;
  return name && typeof name === 'string' && kcal > 0 && kcal < 950
    && n.proteins_100g != null && n.carbohydrates_100g != null && n.fat_100g != null;
}

export default async function handler(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 80);
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (q.length < 2) return res.status(400).json({ error: 'Missing query' });

  // 1) Nouveau moteur de recherche OpenFoodFacts (rapide)
  let products = [];
  const a = await getJson('https://search.openfoodfacts.org/search?page_size=30&langs=fr&fields=' + FIELDS
    + '&q=' + encodeURIComponent(q), 5000);
  if (a && Array.isArray(a.hits)) products = a.hits;
  // 2) Ancien moteur en secours
  if (!products.filter(usable).length) {
    const b = await getJson('https://fr.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1'
      + '&page_size=24&fields=' + FIELDS + '&search_terms=' + encodeURIComponent(q), 6000);
    if (b && Array.isArray(b.products)) products = b.products;
  }
  // Le nouveau moteur renvoie parfois des noms par langue : on les ramène à du texte
  products = products.map(p => {
    if (p.product_name && typeof p.product_name === 'object') p.product_name = p.product_name.fr || p.product_name.main || Object.values(p.product_name)[0];
    if (Array.isArray(p.brands)) p.brands = p.brands.join(', ');
    if (typeof p.brands === 'string') p.brands = p.brands.split(',').map(s => s.trim().replace(/^[a-z]{2}:/i, '')).filter(Boolean).join(', ');
    return p;
  }).filter(usable).slice(0, 12);

  if (products.length) res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).json({ products });
}
