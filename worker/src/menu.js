// Меню MAISON — French Hot Dogs. Цены в сумах. desc/name — русский, desc_uz/name_uz — узбекский.
// Меняете цены здесь — после этого `npx wrangler deploy` (см. README).

// Все позиции меню (хот-доги и напитки). cat: "hotdog" по умолчанию; poster — название в кассе Poster, если другое.
export const HOTDOGS = {
  cheese: {
    name: "Cheese", price: 25000,
    desc: "Канадская сосиска, моцарелла, тартар и сырный соус",
    desc_uz: "Kanada sosiskasi, motsarella, tartar va pishloqli sous",
  },
  barbecue: {
    name: "Barbecue", price: 25000,
    desc: "Две охотничьи колбаски и соус барбекю",
    desc_uz: "Ikkita ovchi kolbasasi va barbekyu sousi",
  },
  baguette: {
    name: "Baguette", price: 20000,
    desc: "Канадская сосиска, соус тартар и кетчуп",
    desc_uz: "Kanada sosiskasi, tartar sousi va ketchup",
  },
  crispy: {
    name: "Crispy", price: 15000,
    desc: "Сосиска, помидор, солёный огурец, хрустящий лук, кетчуп и майонез",
    desc_uz: "Sosiska, pomidor, tuzlangan bodring, qarsildoq piyoz, ketchup va mayonez",
  },
  fresh: {
    name: "Fresh", price: 15000,
    desc: "Сосиска, помидор, солёный огурец, айсберг, кетчуп и майонез",
    desc_uz: "Sosiska, pomidor, tuzlangan bodring, aysberg salati, ketchup va mayonez",
  },
  classique: {
    name: "Classique", price: 12000,
    desc: "Сосиска, кетчуп и майонез. Без овощей",
    desc_uz: "Sosiska, ketchup va mayonez. Sabzavotlarsiz",
  },
  hunter: {
    name: "Hunter", price: 25000, poster: ["Maison Hunter"],
    desc: "", desc_uz: "",
  },
  // напитки: cat "drink", без топпингов (notop); name_uz — если название на узбекском другое
  cola: {
    cat: "drink", notop: true, name: "Coca-Cola 0,5", price: 10000, poster: ["Cola 0,5"],
    desc: "Газированный напиток", desc_uz: "Gazlangan ichimlik",
  },
  fanta: {
    cat: "drink", notop: true, name: "Fanta", price: 10000, poster: ["Fanta"],
    desc: "Газированный напиток", desc_uz: "Gazlangan ichimlik",
  },
  fusetea: {
    cat: "drink", notop: true, name: "Fuse Tea", price: 10000, poster: ["Fuse Tea"],
    desc: "Холодный чай", desc_uz: "Sovuq choy",
  },
  water: {
    cat: "drink", notop: true, name: "Вода без газа", name_uz: "Gazsiz suv", price: 5000, poster: ["Bez gaz"],
    desc: "Питьевая вода", desc_uz: "Ichimlik suvi",
  },
};

// poster — как топпинг называется в меню кассы Poster, если не так, как в боте
export const TOPPINGS = {
  sausage: { name: "Сосиска", name_uz: "Sosiska", price: 5000, poster: ["sosiska kanadskaya"] },
  squash: { name: "Кабачковая икра", name_uz: "Qovoqcha ikrasi", price: 5000, poster: ["ikra"] },
  cheese_sauce: { name: "Сырный соус", name_uz: "Pishloqli sous", price: 5000 },
  corn: { name: "Кукуруза", name_uz: "Makkajo'xori", price: 5000, poster: ["kukuruza"] },
  bbq: { name: "Соус барбекю", name_uz: "Barbekyu sousi", price: 5000 },
};

export const INSTAGRAM = "maison.hotdogs";
export const PHONE = "+998 97 708 10 80";
