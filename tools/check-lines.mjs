import { Chess } from 'chess.js';
const lines = {
  accept: 'd4 d5 c4 dxc4 Qa4+ c6 Qxc4',
  trap: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8',
  quiet: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 e3',
};
for (const [k, s] of Object.entries(lines)) {
  const g = new Chess();
  const out = [];
  for (const san of s.split(' ')) {
    if (san === 'Qd2') console.log('  legal replies before Qd2:', g.moves().join(' '));
    if (san === 'dxc4') console.log('  attackers of c4 by white:', g.attackers('c4', 'w').join(' ') || '(none)');
    const m = g.move(san);
    out.push(`${m.san}[${m.from}${m.to}${m.captured ? 'x' + m.captured : ''}]`);
  }
  console.log(k, out.join(' '));
  console.log('  ', g.fen());
}
