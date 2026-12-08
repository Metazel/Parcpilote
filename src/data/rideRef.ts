import type { FactsPart, RideType } from '../domain/rideFacts';
import type { Place } from '../domain/types';
import { normalizeName } from './catalog';
import type { DestinationId } from './destinations';

/**
 * ParcPilote referential: ride types written by ParcPilote, from general knowledge of the rides
 * and, later, from notes taken on site by testers. Never copied from a park's website.
 * Types only: height limits come from the visitor, the feed or OpenStreetMap, and are checked on site.
 * Names are matched exactly (after normalisation), in the feed's language or in French.
 */
type Entry = readonly [type: RideType, ...names: string[]];

const REF: Partial<Record<DestinationId, readonly Entry[]>> = {
  dlp: [
    ['coaster', 'Big Thunder Mountain', 'Indiana Jones and the Temple of Peril', 'Star Wars Hyperspace Mountain', 'Casey Jr. – le Petit Train du Cirque', 'Avengers Assemble: Flight Force', "Crush's Coaster", 'RC Racer'],
    ['dark', 'Phantom Manor', 'Pirates of the Caribbean', "Peter Pan's Flight", 'Blanche-Neige et les Sept Nains', 'Les Voyages de Pinocchio', '"it\'s a small world"', 'Le Pays des Contes de Fées', 'Buzz Lightyear Laser Blast', 'Spider-Man W.E.B. Adventure', 'Ratatouille : L’Aventure Totalement Toquée de Rémy', 'Cars Road Trip', 'Frozen Ever After'],
    ['transport', 'Thunder Mesa Riverboat Landing'],
    ['walk', 'La Cabane des Robinson', "Le Passage Enchanté d'Aladdin", "Alice's Curious Labyrinth", 'Les Mystères du Nautilus'],
    ['spin', 'Le Carrousel de Lancelot', 'Dumbo the Flying Elephant', "Mad Hatter's Tea Cups", 'Orbitron', 'Cars Quatre Roues Rallye', 'Slinky Dog Zigzag Spin', 'Rapunzel Tangled Spin'],
    ['drive', 'Autopia'],
    ['film', 'Star Tours: The Adventures Continue', "Mickey's PhilharMagic"],
    ['tower', 'The Twilight Zone Tower of Terror', 'Toy Soldiers Parachute Drop'],
  ],
  futuroscope: [
    ['coaster', 'Destination Mars', 'Objectif Mars'],
    ['film', 'The Extraordinary Journey', "L'Extraordinaire Voyage", 'Tornado Chasers', 'Chasseurs de Tornades', 'Arthur, the 4D adventure', "Arthur, l'Aventure 4D", 'Dynamic Vienne', 'La Vienne Dynamique', 'The Time Machine', 'La Machine à Voyager dans le Temps'],
    ['spin', 'Dances with Robots', 'Danse avec les Robots'],
    ['drive', 'Budding Drivers'],
    ['play', 'Futuropolis'],
  ],
  asterix: [
    ['coaster', 'Thunder 2 Zeus', 'Tonnerre 2 Zeus', 'By Toutatis!', 'Toutatis', 'The Pegasus Express', 'Pégase Express', 'The "Hurrah" Trail', 'La Trace du Hourra', "Icarus's Flight", "Le Vol d'Icare"],
    ['water', 'The Menhir Express', 'Menhir Express', "The Pirate's Revenge - The Big Splash", 'Le Grand Splatch', 'Romulus and Rapidus', 'Romus et Rapidus'],
    ['film', 'Beware Menhirs!', 'Attention Menhir !'],
    ['spin', 'Discobelix', 'Discobélix', 'The Trojan Horse', 'Le Cheval de Troie', "Caesar's Carousel", 'The Cauldrons'],
    ['tower', 'The Galley', 'La Galère'],
    ['kids', 'The Mini Flying Chairs'],
    ['transport', 'The Mini Train'],
    ['drive', 'Mini Bumper Chariots'],
    ['play', 'Getafix Play Area', 'Little Oaks Play Area', 'The Golden Boar Playground'],
  ],
  europapark: [
    ['coaster', 'Silver Star', 'blue fire Megacoaster', 'WODAN - Timburcoaster', 'Eurosat - CanCan Coaster', 'Euro-Mir', 'Matterhorn-Blitz', 'Swiss Bob Run', 'Pegasus', "Alpine Express 'Enzian'", 'Alpenexpress Coastiality', 'Voltron Nevera powered by Rimac'],
    ['water', 'Water rollercoaster Poseidon', 'Atlantica SuperSplash', 'Tirol Log Flume', 'Fjord-Rafting'],
    ['dark', 'ARTHUR', 'Pirates in Batavia', 'Jim Button – Journey through Morrowland', 'Josefina’s Magical Imperial Journey', 'Atlantis Adventure', 'Madame Freudenreich Curiosités'],
    ['film', 'Voletarium'],
    ['transport', 'Panorama Train Station Russia', 'Panorama Train Paddington Station', 'Panorama Train Station Spain', 'Panorama Train Station Germany', 'Monorail Iceland', 'Monorail Luxembourg', "EP Express station 'Greece'", "EP Express station 'Spain'", "EP Express station 'Hotels'", 'EP-Express Station Alexanderplatz'],
    ['spin', "'Bellevue' Ferris Wheel", "Vienna Wave Swing - 'Glückspilz'"],
    ['tower', 'Vindjammer'],
    ['drive', 'Mini-Scooters', 'Vintage Cars'],
    ['kids', "Old Mac Donald's Tractor Fun"],
  ],
  gardaland: [
    ['coaster', 'Raptor', 'Blue Tornado', 'Oblivion The Black Hole', 'Mammut'],
    ['water', 'Fuga da Atlantide', 'Colorado Boat', 'Jungle Rapids'],
    ['dark', 'Jumanji - The Adventure'],
    ['tower', 'Space Vertigo'],
    ['transport', 'Monorotaia', 'Transgardaland Express'],
    ['spin', 'Giostra Cavalli'],
  ],
  nigloland: [
    ['coaster', 'Spatiale Experience - Grand-Huit', 'Alpina Blitz', 'Noisette Express'],
    ['water', 'Rivière Canadienne', 'Krampus Expédition'],
    ['dark', 'Manoir Hanté'],
    ['tower', "Donjon de l'Extrême", 'Galion Pirate'],
    ['transport', 'Chemin de Fer'],
    ['spin', 'Grande Roue', 'Carrousel Eden Palais'],
    ['drive', 'Tacots 1900', 'Bumper Cars', 'Route 66', "Route de l'Essence"],
  ],
};

const BY_DEST = new Map<DestinationId, ReadonlyMap<string, RideType>>();

function index(dest: DestinationId): ReadonlyMap<string, RideType> {
  let m = BY_DEST.get(dest);
  if (!m) {
    const built = new Map<string, RideType>();
    for (const [type, ...names] of REF[dest] ?? []) for (const n of names) built.set(normalizeName(n), type);
    BY_DEST.set(dest, (m = built));
  }
  return m;
}

/** Referential layer for a catalogue: ride id → type. */
export function refLayer(dest: DestinationId, catalog: ReadonlyMap<string, Place>): Map<string, FactsPart> {
  const idx = index(dest);
  const out = new Map<string, FactsPart>();
  if (idx.size === 0) return out;
  for (const [id, p] of catalog) {
    if (p.kind !== 'ride') continue;
    const type = idx.get(normalizeName(p.name));
    if (type) out.set(id, { type });
  }
  return out;
}

/** Every referential name, for tests. */
export function refNames(dest: DestinationId): string[] {
  return (REF[dest] ?? []).flatMap(([, ...names]) => names);
}

/**
 * Scenic rides that run mostly outdoors (a boat among miniatures, a jeep tour): not a shelter
 * from the rain, whatever their type.
 */
const OUTDOOR_SCENIC = new Set(['Le Pays des Contes de Fées', 'Cars Road Trip', 'Rivière Canadienne'].map(normalizeName));

/** Covered rides worth suggesting in a shower: dark rides and films, outdoor scenic rides aside. */
export function isCovered(place: Place, type: RideType | null | undefined): boolean {
  return (type === 'dark' || type === 'film') && !OUTDOOR_SCENIC.has(normalizeName(place.name));
}
