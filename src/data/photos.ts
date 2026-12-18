// Photography: Unsplash images used under the Unsplash License (https://unsplash.com/license),
// which permits free commercial and non-commercial use without attribution. We credit photographers
// anyway (see PHOTO_CREDITS / Guide tab). Images are hotlinked from images.unsplash.com; when they
// cannot load (offline, blocked network) the <Photo> component falls back to an illustrated tile.
// Photos show the type of venue/dish only — they are NOT photos of the fictional demo restaurants.

const U = (id: string, w = 800) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;

export const PHOTO_CREDITS: [string, string][] = [
  ['1788999424381-b2fbb078997b', 'Ali Aziz'], ['1722587544083-057ef8a58925', 'Thimotius Timmy'], ['1722587563138-556bf8e966a9', 'Thimotius Timmy'],
  ['1512621776951-a57141f2eefd', 'Anna Pelzer'], ['1778142375628-73010ebde16a', 'Aleksandra Dementeva'], ['1589778655375-3e622a9fc91c', 'Barun Ghosh'],
  ['1513104890138-7c749659a591', 'Ivan Torres'], ['1574071318508-1cdbab80d002', 'Aurélien Lemasson-Théobald'], ['1598023696416-0193a0bcd302', 'amirali mirhashemian'],
  ['1645112411341-6c4fd023714a', 'engin akyurt'], ['1555949258-eb67b1ef0ceb', 'Pixzolo Photography'], ['1551183053-bf91a1d81141', 'amirali mirhashemian'],
  ['1547496502-affa22d38842', 'Yoav Aziz'], ['1516197370049-569c4eaba1d6', 'Toa Heftiba'], ['1542367592-8849eb950fd8', 'Lior Shapira'],
  ['1601050690597-df0568f70950', 'kabir cheema'], ['1588644525273-f37b60d78512', 'Abhishek Sanwa Limbu'], ['1631452180539-96aca7d48617', 'Kalyani Akella'],
  ['1517248135467-4c7edcad34c4', 'Jason Leung'], ['1595854341625-f33ee10dbf94', 'Inna Gurina'], ['1564936281291-294551497d81', 'Louis Hansel'],
];

export const RESTAURANT_PHOTO: Record<string, string> = {
  r1: U('1788999424381-b2fbb078997b', 1000),
  r2: U('1722587544083-057ef8a58925', 1000),
  r3: U('1722587563138-556bf8e966a9', 1000),
  r4: U('1512621776951-a57141f2eefd', 1000),
  r5: U('1778142375628-73010ebde16a', 1000),
  r6: U('1589778655375-3e622a9fc91c', 1000),
};

export const CUISINE_TILES: { label: string; q: string; img: string }[] = [
  { label: 'Pizza', q: 'Italian', img: U('1513104890138-7c749659a591', 300) },
  { label: 'Pasta', q: 'Pasta', img: U('1551183053-bf91a1d81141', 300) },
  { label: 'Cafés', q: 'Cafe', img: U('1516197370049-569c4eaba1d6', 300) },
  { label: 'North Indian', q: 'North Indian', img: U('1542367592-8849eb950fd8', 300) },
  { label: 'Healthy', q: 'Healthy', img: U('1547496502-affa22d38842', 300) },
  { label: 'Snacks', q: 'Cafe', img: U('1601050690597-df0568f70950', 300) },
];

// Dish photos by menu item name (shared across restaurants). Items without a match use the illustrated fallback.
export const DISH_PHOTO: Record<string, string> = {
  'Margherita Pizza': U('1574071318508-1cdbab80d002', 400),
  'Spicy Chicken Pepperoni Pizza': U('1598023696416-0193a0bcd302', 400),
  'Alfredo Pasta': U('1645112411341-6c4fd023714a', 400),
  'Arrabbiata Penne': U('1555949258-eb67b1ef0ceb', 400),
  'Caesar Salad': U('1547496502-affa22d38842', 400),
  'Veg Biryani': U('1588644525273-f37b60d78512', 400),
  'Butter Chicken': U('1542367592-8849eb950fd8', 400),
  'Loaded Nachos': U('1631452180539-96aca7d48617', 400),
};

export const HERO_PHOTO = U('1517248135467-4c7edcad34c4', 1200);
export const BANNER_PHOTOS = [U('1595854341625-f33ee10dbf94', 900), U('1564936281291-294551497d81', 900)];
