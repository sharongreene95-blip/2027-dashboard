import type { Draft, MealKind, MealTag } from "@/data/schema";

export type Food = Draft<"recipes"> & { id: string };

const starter = (
  title: string,
  minutes: number,
  tags: MealTag[],
  ingredients: string[],
  steps: string,
  kind: MealKind = "dinner",
): Food => ({
  id: `starter:${title.toLowerCase().replace(/[^a-z]+/g, "-")}`,
  title,
  kind,
  servings: 4,
  minutes,
  tags,
  ingredients: ingredients.join("\n"),
  steps,
  // Left at 0 on purpose: a made-up number would be worse than none.
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
});

/** Plain family meals to start from. Each makes four servings. */
export const STARTERS: Food[] = [
  starter("Sheet pan chicken and potatoes", 45, ["kids", "protein"], ["2 lb chicken thighs", "2 lb potatoes", "1 lb broccoli", "2 tbsp olive oil"], "Heat the oven to 425°F. Cut the potatoes small, oil and salt everything. Roast potatoes and chicken 25 minutes, add broccoli, roast 12 more. Chicken is done at 165°F."),
  starter("Ground turkey tacos", 20, ["kids", "protein"], ["1.5 lb ground turkey", "12 tortillas", "1 packet taco seasoning", "1 head lettuce", "1 cup shredded cheese", "1 jar salsa"], "Brown the turkey, add seasoning and a splash of water. Put everything on the table and let everyone build their own."),
  starter("Bean and cheese quesadillas", 15, ["kids", "cheap", "meatless"], ["8 tortillas", "2 cans black beans", "2 cups shredded cheese", "1 jar salsa", "2 bell peppers"], "Mash the beans, fill tortillas with beans and cheese, and crisp in a dry pan 3 minutes a side. Serve with salsa and raw peppers."),
  starter("Spaghetti with meat sauce", 30, ["kids", "cheap", "prep"], ["1 lb spaghetti", "1 lb ground beef", "1 jar pasta sauce", "1 bag salad greens"], "Brown the beef, add the sauce and simmer while the pasta cooks. Serve with salad."),
  starter("Salmon, rice and green beans", 25, ["protein"], ["1.5 lb salmon", "2 cups rice", "1 lb green beans", "1 lemon"], "Start the rice. Roast salmon and green beans at 400°F for 12–15 minutes. Finish with lemon."),
  starter("Slow cooker chili", 20, ["cheap", "protein", "prep"], ["1 lb ground beef", "2 cans kidney beans", "2 cans diced tomatoes", "1 onion", "1 packet chili seasoning"], "Brown the beef and onion. Put everything in the slow cooker for 6 hours on low. Twenty minutes is the hands-on time."),
  starter("Egg fried rice", 20, ["kids", "cheap", "meatless"], ["2 cups rice", "8 eggs", "1 bag frozen peas and carrots", "3 tbsp soy sauce", "1 bunch green onions"], "Best with cold, cooked rice. Scramble the eggs, set aside. Fry rice and vegetables, add soy sauce, stir the eggs back in."),
  starter("Burger bowls", 25, ["kids", "protein"], ["1.5 lb ground beef", "1 bag frozen potato wedges", "1 head lettuce", "2 tomatoes", "1 jar pickles", "1 cup shredded cheese"], "Bake the wedges. Brown the beef with salt and pepper. Build bowls, with ketchup and mustard on the side."),
  starter("Chicken stir-fry", 25, ["protein"], ["1.5 lb chicken breast", "2 bags stir-fry vegetables", "2 cups rice", "1 bottle stir-fry sauce"], "Start the rice. Cook sliced chicken through, set aside. Cook the vegetables hot and fast, then add chicken and sauce."),
  starter("Breakfast for dinner", 20, ["kids", "cheap", "meatless"], ["8 eggs", "1 loaf bread", "4 bananas", "1 tub yogurt"], "Scrambled eggs, toast and fruit with yogurt."),
  starter("Rotisserie chicken wraps", 10, ["kids", "protein"], ["1 rotisserie chicken", "8 tortillas", "1 bag salad greens", "1 cucumber", "1 tub hummus"], "Shred the chicken. Fill tortillas with hummus, greens, cucumber and chicken."),
  starter("Lentil soup", 40, ["cheap", "meatless", "prep"], ["2 cups lentils", "4 carrots", "1 onion", "2 cans diced tomatoes", "1 carton broth", "1 loaf bread"], "Soften onion and carrot, add everything else and simmer 30 minutes. Serve with bread."),
  starter("Baked ziti", 50, ["kids", "cheap", "meatless", "prep"], ["1 lb ziti", "1 jar pasta sauce", "1 tub ricotta", "2 cups mozzarella", "1 bag salad greens"], "Boil the pasta 2 minutes short. Mix with sauce and ricotta, top with mozzarella, bake at 375°F for 25 minutes."),
  starter("Pulled pork sandwiches", 15, ["kids", "protein", "prep"], ["3 lb pork shoulder", "1 bottle barbecue sauce", "8 buns", "1 bag coleslaw mix"], "Slow cook the pork 8 hours on low. Shred, add sauce, and pile on buns with slaw. Fifteen minutes is the hands-on time."),
  starter("Shrimp and broccoli pasta", 20, ["protein"], ["1 lb shrimp", "1 lb pasta", "1 lb broccoli", "4 cloves garlic", "1 lemon"], "Add broccoli to the pasta water for the last 3 minutes. Cook shrimp with garlic 3 minutes, then toss it all with lemon and oil."),
  starter("Loaded baked potatoes", 15, ["kids", "cheap", "meatless"], ["4 large potatoes", "1 lb broccoli", "1 cup shredded cheese", "1 can baked beans", "1 tub sour cream"], "Microwave pricked potatoes 10 minutes, turning once. Top with whatever everyone likes."),
  starter("Greek chicken bowls", 30, ["protein", "prep"], ["1.5 lb chicken breast", "2 cups rice", "1 cucumber", "2 tomatoes", "1 tub tzatziki", "1 cup feta"], "Start the rice. Cook seasoned chicken through and slice. Build bowls and add tzatziki."),
  starter("Naan pizzas", 15, ["kids", "cheap", "meatless"], ["4 naan breads", "1 jar pizza sauce", "2 cups mozzarella", "2 bell peppers"], "Top the naan and bake at 425°F for 8–10 minutes."),
  starter("Turkey meatballs and couscous", 35, ["kids", "protein", "prep"], ["1.5 lb ground turkey", "1 egg", "1 cup breadcrumbs", "1.5 cups couscous", "1 jar pasta sauce", "2 zucchini"], "Mix turkey, egg and crumbs, roll, and bake at 400°F for 18 minutes. Warm in the sauce. Roast zucchini alongside."),
  starter("Chickpea curry", 25, ["cheap", "meatless", "prep"], ["2 cans chickpeas", "1 can coconut milk", "1 can diced tomatoes", "1 jar curry paste", "1 bag spinach", "2 cups rice"], "Start the rice. Fry 2 spoons of curry paste, add chickpeas, tomatoes and coconut milk, simmer 15 minutes, then stir in spinach."),
];
