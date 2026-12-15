# Food & Nutrition Data Sources

Sprout prioritizes deterministic, database-backed nutrition numbers over AI guesses. All seeded food records in `supabase/seed/foods.csv` come from public-domain or open reference sources documented below.

## 1. USDA FoodData Central — SR Legacy (April 2018)

- **Source:** U.S. Department of Agriculture, Agricultural Research Service, FoodData Central (`FoodData_Central_sr_legacy_food_csv_2018-04.zip`).
- **URL:** `https://fdc.nal.usda.gov/`
- **License:** Public Domain (CC0 1.0 Universal / U.S. Government Work). No attribution required legally, though documented here for transparency.
- **Usage in Sprout:** Supplies ~2,340 everyday whole foods, ingredients, grains, dairy, poultry, seafood, fruits, vegetables, nuts, legumes, beverages, and baked goods (`source = 'usda'`, `source_ref = 'usda:<fdc_id>'`), along with verified household serving weights derived from `food_portion.csv`.
- **Nutrients mapped (per 100 g):**
  - Energy (kcal): Nutrient ID `1008` (fallback `2047` / `2048`)
  - Protein (g): Nutrient ID `1003`
  - Carbohydrate, by difference (g): Nutrient ID `1005`
  - Total lipid / fat (g): Nutrient ID `1004`
  - Dietary fiber (g): Nutrient ID `1079`
  - Total sugars (g): Nutrient ID `2000` (fallback `1063`)
  - Sodium (mg): Nutrient ID `1093`

## 2. Curated Regional & Home-Cooked Staples (`source = 'seed'`)

- **Scope:** ~50+ everyday Indian, South Asian, and home-cooked staples (e.g., `Whole wheat roti` with aliases `chapati`, `roti`, `phulka`; `Toor dal tadka`; `Paneer bhurji`; `Idli`; `Masala dosa`; `Kanda poha`; `Rava upma`; `Moong dal khichdi`; `Chicken biryani`; `Curd / Dahi`; `Masala chai`) plus common everyday preparations (`Boiled egg, whole`, `Rolled oats, cooked with water`, `Whey protein powder`).
- **Reference Basis:** Ingredient compositions cross-checked against USDA FoodData Central and standard Indian Food Composition Tables (IFCT 2017, ICMR–National Institute of Nutrition) for typical home-cooked recipes.
- **License:** Original recipe-aggregated compilation created for Sprout (CC0 / MIT compatible).

## 3. Generic Household Unit Standards (`generic_units`)

Fallback gram/ml equivalents used when a food does not have a food-specific entry in `food_units`:

| Unit    | Grams / ml | Note                          |
| ------- | ---------: | ----------------------------- |
| `g`     |          1 | Gram                          |
| `ml`    |          1 | Milliliter (water-equivalent) |
| `tsp`   |          5 | Teaspoon                      |
| `tbsp`  |         15 | Tablespoon                    |
| `cup`   |        240 | Standard cup                  |
| `glass` |        250 | Standard drinking glass       |
| `bowl`  |        250 | Standard medium serving bowl  |

> Note: `piece` and `slice` are intentionally omitted from `generic_units` because their weight varies widely by food; they come from `food_units` or fall back to `default_serving_g` with an assumed-serving flag.
