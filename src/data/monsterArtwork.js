const MONSTER_ARTWORK = Object.freeze({
  Goblin: { src: '/assets/monsters/goblin.svg' },
  Esqueleto: { src: '/assets/monsters/skeleton.svg' },
  Bandido: { src: '/assets/monsters/bandit.svg' },
  Lobo: { src: '/assets/monsters/wolf.svg' },
  Orco: { src: '/assets/monsters/orc.svg' },
  Zombi: { src: '/assets/monsters/zombie.svg' },
  Cultista: { src: '/assets/monsters/cultist.svg' },
  'Araña Gigante': { src: '/assets/monsters/spider.svg' },
  Ogro: { src: '/assets/monsters/ogre.svg' },
  'Oso Lechuza': {
    layers: ['/assets/monsters/bear-head.svg', '/assets/monsters/owl.svg'],
  },
});

export const getMonsterArtwork = (name) => {
  const baseName = String(name || '').trim().replace(/\s+#?\d+$/, '');
  return MONSTER_ARTWORK[baseName] || null;
};
