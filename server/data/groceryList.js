/**
 * Liste d'épicerie « normale » : les produits courants qu'on peut mettre dans son panier,
 * classés par rayon. `query` est le terme cherché dans les circulaires, `category` la
 * catégorie de comparaison de l'optimiseur (fruits, legumes, viandes, laitier, epicerie).
 */

const aisle = (id, label, emoji, category, products) => ({
  id,
  label,
  emoji,
  items: products.map((p) => {
    const [label, query] = Array.isArray(p) ? p : [p, p];
    return { label, query: query.toLowerCase(), category };
  }),
});

export const GROCERY_LIST = [
  aisle('fruits', 'Fruits', '🍎', 'fruits', [
    'Pommes', 'Bananes', 'Oranges', ['Clémentines', 'clémentines'], 'Poires', 'Raisins', 'Fraises', 'Bleuets',
    'Framboises', 'Ananas', 'Mangues', 'Kiwis', 'Avocats', 'Citrons', 'Limes', 'Pamplemousses', 'Melon',
    'Cantaloup', 'Pêches', 'Prunes', 'Cerises', 'Dattes',
  ]),
  aisle('legumes', 'Légumes', '🥦', 'legumes', [
    'Pommes de terre', 'Patates douces', 'Carottes', 'Oignons', ['Oignons verts', 'oignons verts'], 'Ail',
    'Tomates', 'Concombres', 'Poivrons', 'Laitue', ['Laitue romaine', 'romaine'], 'Épinards', 'Brocoli',
    'Chou-fleur', 'Chou', 'Céleri', 'Champignons', 'Courgettes', 'Courges', 'Aubergines', 'Haricots verts',
    ['Maïs', 'maïs'], 'Asperges', 'Betteraves', 'Navets', 'Poireaux', 'Radis', 'Coriandre', 'Persil',
    ['Salade en sac', 'salade'],
  ]),
  aisle('viandes', 'Viandes', '🥩', 'viandes', [
    'Poitrine de poulet', ['Cuisses de poulet', 'cuisses de poulet'], ['Ailes de poulet', 'ailes de poulet'],
    ['Poulet entier', 'poulet entier'], ['Bœuf haché', 'boeuf haché'], ['Steak', 'steak'],
    ['Rôti de bœuf', 'rôti de boeuf'], ['Cubes de bœuf', 'cubes de boeuf'], 'Côtelettes de porc',
    ['Longe de porc', 'longe de porc'], ['Porc haché', 'porc haché'], 'Côtes levées', 'Bacon', 'Saucisses',
    'Jambon', ['Dinde hachée', 'dinde hachée'], 'Agneau', 'Veau', ['Charcuterie', 'charcuterie'],
  ]),
  aisle('poissons', 'Poissons et fruits de mer', '🐟', 'viandes', [
    'Saumon', 'Truite', 'Tilapia', 'Morue', 'Aiglefin', 'Crevettes', 'Pétoncles', 'Moules',
    ['Thon en conserve', 'thon'], ['Bâtonnets de poisson', 'poisson pané'],
  ]),
  aisle('laitier', 'Produits laitiers et œufs', '🥛', 'laitier', [
    'Lait', ['Œufs', 'oeufs'], 'Beurre', 'Margarine', ['Fromage cheddar', 'cheddar'], 'Mozzarella',
    ['Fromage râpé', 'fromage râpé'], ['Fromage à la crème', 'fromage à la crème'], 'Yogourt',
    ['Yogourt grec', 'yogourt grec'], ['Crème 35 %', 'crème'], ['Crème sure', 'crème sure'],
    ['Cottage', 'cottage'], ['Boisson d’amande', "boisson d'amande"], ['Boisson d’avoine', "boisson d'avoine"],
  ]),
  aisle('boulangerie', 'Boulangerie', '🍞', 'epicerie', [
    'Pain', ['Pain tranché', 'pain tranché'], 'Bagels', ['Pains à hamburger', 'pains hamburger'],
    'Tortillas', 'Pitas', 'Croissants', 'Muffins', ['Muffins anglais', 'muffins anglais'],
  ]),
  aisle('dejeuner', 'Déjeuner', '🥣', 'epicerie', [
    'Céréales', 'Gruau', 'Café', 'Thé', ['Beurre d’arachide', "beurre d'arachide"], 'Confiture',
    ['Sirop d’érable', "sirop d'érable"], 'Miel', ['Pâte à tartiner', 'tartiner'], 'Gaufres',
  ]),
  aisle('epicerie', 'Épicerie sèche', '🍝', 'epicerie', [
    ['Pâtes', 'pâtes'], 'Riz', 'Farine', 'Sucre', ['Huile d’olive', "huile d'olive"],
    ['Huile végétale', 'huile végétale'], ['Sauce tomate', 'sauce tomate'], ['Sauce pour pâtes', 'sauce pour pâtes'],
    ['Tomates en conserve', 'tomates en conserve'], ['Soupe', 'soupe'], ['Bouillon', 'bouillon'],
    ['Haricots en conserve', 'haricots'], 'Lentilles', 'Pois chiches', 'Couscous', 'Semoule', 'Quinoa',
    ['Macaroni au fromage', 'macaroni'],
  ]),
  aisle('condiments', 'Condiments et épices', '🧂', 'epicerie', [
    'Ketchup', 'Moutarde', 'Mayonnaise', ['Vinaigrette', 'vinaigrette'], 'Vinaigre', ['Sauce soya', 'sauce soya'],
    ['Sauce BBQ', 'sauce bbq'], 'Salsa', 'Cornichons', 'Olives', ['Épices', 'épices'], 'Sel', 'Poivre',
  ]),
  aisle('collations', 'Collations', '🍪', 'epicerie', [
    'Croustilles', 'Craquelins', 'Biscuits', ['Barres tendres', 'barres'], 'Noix', 'Amandes', 'Maïs soufflé',
    'Chocolat', 'Bonbons', ['Compote de pommes', 'compote'],
  ]),
  aisle('surgeles', 'Surgelés', '🧊', 'epicerie', [
    ['Légumes surgelés', 'légumes surgelés'], ['Fruits surgelés', 'fruits surgelés'], ['Frites', 'frites'],
    ['Pizza surgelée', 'pizza'], ['Crème glacée', 'crème glacée'], ['Repas surgelés', 'repas surgelés'],
    ['Pépites de poulet', 'croquettes de poulet'],
  ]),
  aisle('boissons', 'Boissons', '🧃', 'epicerie', [
    ['Jus d’orange', "jus d'orange"], ['Jus de pomme', 'jus de pomme'], ['Eau embouteillée', 'eau'],
    ['Eau pétillante', 'eau pétillante'], ['Boissons gazeuses', 'boissons gazeuses'], ['Thé glacé', 'thé glacé'],
  ]),
];
