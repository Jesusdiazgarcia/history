const MONSTER_ARTWORK = Object.freeze({
  Goblin: { src: '/assets/monsters/goblin.jpg' },
  Esqueleto: { src: '/assets/monsters/skeleton.jpg' },
  Bandido: { src: '/assets/monsters/bandit.jpg' },
  Lobo: { src: '/assets/monsters/wolf.jpg' },
  Orco: { src: '/assets/monsters/orc.jpg' },
  Zombi: { src: '/assets/monsters/zombie.jpg' },
  Cultista: { src: '/assets/monsters/cultist.png' },
  'Araña Gigante': { src: '/assets/monsters/spider.jpg' },
  Ogro: { src: '/assets/monsters/ogre.jpg' },
  'Oso Lechuza': { src: '/assets/monsters/owlbear.png' },
});

export const getMonsterArtwork = (name) => {
  const baseName = String(name || '').trim().replace(/\s+(?:#?\d+|\(\d+\))$/, '');
  return MONSTER_ARTWORK[baseName] || null;
};
