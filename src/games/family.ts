import { FIGURES, rng } from './logic';

/**
 * Games for the whole family in the queue: one phone, several players, out loud.
 * Original word lists, for all ages.
 */

export const DECKS = {
  animaux: {
    label: 'Animaux',
    words: [
      'Girafe', 'Pingouin', 'Kangourou', 'Escargot', 'Dauphin', 'Hibou', 'Crocodile', 'Écureuil', 'Flamant rose', 'Tortue',
      'Éléphant', 'Hérisson', 'Paon', 'Pieuvre', 'Zèbre', 'Chauve-souris', 'Lapin', 'Requin', 'Coccinelle', 'Ours polaire',
      'Chameau', 'Perroquet', 'Grenouille', 'Panda', 'Mouton', 'Abeille', 'Lion', 'Singe', 'Vache', 'Baleine',
    ],
  },
  metiers: {
    label: 'Métiers',
    words: [
      'Pompier', 'Boulanger', 'Astronaute', 'Dentiste', 'Facteur', 'Pilote d’avion', 'Coiffeur', 'Jardinier', 'Magicien', 'Clown',
      'Chef cuisinier', 'Policier', 'Vétérinaire', 'Peintre', 'Plombier', 'Chanteur', 'Photographe', 'Maître-nageur', 'Archéologue', 'Chauffeur de bus',
      'Infirmier', 'Pâtissier', 'Danseur', 'Pêcheur', 'Professeur', 'Détective', 'Explorateur', 'Météorologue', 'Bibliothécaire', 'Mécanicien',
    ],
  },
  fete: {
    label: 'À la fête foraine',
    words: [
      'Barbe à papa', 'Grande roue', 'Manège', 'Auto-tamponneuse', 'Montagnes russes', 'Pomme d’amour', 'Ballon', 'Maison hantée', 'Chamboule-tout', 'Train fantôme',
      'Feu d’artifice', 'Churros', 'Peluche géante', 'File d’attente', 'Carrousel', 'Tasses qui tournent', 'Glace à l’eau', 'Pêche aux canards', 'Labyrinthe de miroirs', 'Toboggan',
      'Bateau pirate', 'Tir à la carabine', 'Photo souvenir', 'Plan du parc', 'Casquette', 'Parade', 'Tour de chute', 'Rivière sauvage', 'Billet d’entrée', 'Spectacle',
    ],
  },
  histoire: {
    label: 'Personnages de l’histoire',
    words: FIGURES.map((f) => f.name),
  },
} as const;

export type DeckId = keyof typeof DECKS;

/** A shuffled deck for one round. */
export function deal(deck: DeckId, seed: number): string[] {
  const r = rng(seed);
  const out = [...DECKS[deck].words];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Letters that leave an answer in every category (no K, Q, W, X, Y, Z). */
export const BAC_LETTERS = 'ABCDEFGHIJLMNOPRSTUV';

export const BAC_CATEGORIES = [
  'Un animal',
  'Un prénom',
  'Un fruit ou un légume',
  'Un pays ou une ville',
  'Un métier',
  'Un objet de la maison',
  'Quelque chose qu’on mange au parc',
  'Un sport',
  'Une couleur ou une matière',
  'Un instrument ou une chanson',
  'Un héros ou une héroïne de conte',
  'Quelque chose qu’on voit dans la file',
] as const;

export function bacRound(seed: number): { letter: string; categories: string[] } {
  const r = rng(seed);
  const letter = BAC_LETTERS[Math.floor(r() * BAC_LETTERS.length)]!;
  const pool = [...BAC_CATEGORIES];
  const categories: string[] = [];
  while (categories.length < 5) categories.push(pool.splice(Math.floor(r() * pool.length), 1)[0]!);
  return { letter, categories };
}

/** Questions to trap the player in « Ni oui ni non ». */
export const TRAPS = [
  'Tu aimes les glaces ?',
  'C’est bien toi qui as choisi la dernière attraction ?',
  'Tu as faim ?',
  'Tu es sûr ?',
  'Tu préfères les manèges qui tournent ?',
  'Tu as déjà vu un dauphin ?',
  'Il fait beau aujourd’hui, non ?',
  'Tu veux refaire la même attraction ?',
  'Tu as peur du noir ?',
  'Tu connais la réponse ?',
  'Tu as bien dormi ?',
  'C’est ton premier jour au parc ?',
] as const;

/** Observation challenges for the little ones (and the big ones). */
export const LOOKS = [
  'Trouvez quelque chose de rouge.',
  'Trouvez quelqu’un qui porte un chapeau ou une casquette.',
  'Comptez les drapeaux que vous voyez.',
  'Trouvez un ballon.',
  'Trouvez quelque chose de rond et de jaune.',
  'Trouvez un animal, vrai ou dessiné.',
  'Trouvez une lettre de votre prénom sur un panneau.',
  'Trouvez quelque chose qui tourne.',
  'Comptez les personnes en lunettes de soleil devant vous.',
  'Trouvez une horloge ou une heure affichée.',
  'Trouvez quelque chose de plus grand que le plus grand du groupe.',
  'Trouvez trois couleurs différentes sur un même objet.',
  'Trouvez quelqu’un qui sourit.',
  'Trouvez un nombre plus grand que 10.',
  'Trouvez une plante ou un arbre.',
  'Trouvez quelque chose qui fait du bruit.',
] as const;

export function shuffled<T>(list: readonly T[], seed: number): T[] {
  const r = rng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
