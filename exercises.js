'use strict';
// Exercise library: names, cues and simple side-view pictograms (start -> end).
// Figures face right. Coordinates live in a 100-wide box, floor at y=92.
(() => {
  const STAND = { h: [52, 12], n: [50, 20], e: [51, 35], w: [53, 49], p: [50, 48], k: [50, 70], a: [50, 92] };
  const pose = (o) => Object.assign({}, STAND, o);

  const EX = {
    goblet: {
      name: 'Goblet-Kniebeuge', kind: 'main', unit: 'kg', inc: 2, rest: 120,
      cues: ['Gewicht vor der Brust, Ellbogen nach unten', 'Tief sitzen, Brust bleibt oben, Knie folgen den Zehen'],
      video: 'Goblet Squat Ausführung',
      poses: [
        pose({ e: [53, 34], w: [59, 25], props: [{ t: 'kb', at: [62, 28] }] }),
        { h: [61, 44], n: [57, 52], e: [61, 66], w: [64, 56], p: [42, 78], k: [62, 73], a: [50, 92], props: [{ t: 'kb', at: [67, 58] }] },
      ],
    },
    squat: {
      name: 'Kniebeuge (Langhantel)', kind: 'main', unit: 'kg', inc: 5, rest: 150,
      cues: ['Stange auf dem oberen Rücken, Bauch fest', 'Hüfte nach hinten-unten, Knie nach außen, Fersen bleiben unten'],
      video: 'Kniebeuge Langhantel Ausführung',
      poses: [
        pose({ e: [40, 31], w: [44, 23], props: [{ t: 'plate', at: [43, 24], back: true }] }),
        { h: [61, 44], n: [57, 52], e: [47, 60], w: [51, 54], p: [42, 78], k: [62, 73], a: [50, 92], props: [{ t: 'plate', at: [51, 55], back: true }] },
      ],
    },
    bench: {
      name: 'Bankdrücken', kind: 'main', unit: 'kg', inc: 2.5, rest: 150,
      cues: ['Schulterblätter zusammen, Füße fest am Boden', 'Stange kontrolliert zur unteren Brust, dann hochdrücken'],
      video: 'Bankdrücken Ausführung',
      poses: [
        { h: [20, 62], n: [29, 66], e: [30, 51], w: [31, 36], p: [58, 66], k: [75, 64], a: [82, 90], props: [{ t: 'bench', x1: 16, x2: 70, y: 70 }, { t: 'plate', at: [31, 35] }] },
        { h: [20, 62], n: [29, 66], e: [24, 77], w: [33, 59], p: [58, 66], k: [75, 64], a: [82, 90], props: [{ t: 'bench', x1: 16, x2: 70, y: 70 }, { t: 'plate', at: [34, 57] }] },
      ],
    },
    row: {
      name: 'Rudern am Kabel', kind: 'acc', unit: 'kg', inc: 2.5, rest: 90,
      cues: ['Aufrecht sitzen, Brust raus', 'Griff zum Bauch ziehen, Schulterblätter zusammen, langsam zurück'],
      video: 'Rudern am Kabel sitzend Ausführung',
      poses: [
        { h: [42, 39], n: [40, 47], e: [54, 53], w: [68, 58], p: [40, 77], k: [58, 70], a: [75, 79], foot: [77, 72],
          props: [{ t: 'box', x: 28, y: 80, w: 20, h: 12 }, { t: 'line', from: [68, 58], to: [96, 74], back: true }, { t: 'line', from: [80, 68], to: [80, 92], thick: true }, { t: 'db', at: [68, 58], r: 2.6 }] },
        { h: [42, 39], n: [40, 47], e: [32, 59], w: [46, 62], p: [40, 77], k: [58, 70], a: [75, 79], foot: [77, 72],
          props: [{ t: 'box', x: 28, y: 80, w: 20, h: 12 }, { t: 'line', from: [46, 62], to: [96, 74], back: true }, { t: 'line', from: [80, 68], to: [80, 92], thick: true }, { t: 'db', at: [46, 62], r: 2.6 }] },
      ],
    },
    rdl: {
      name: 'Rumänisches Kreuzheben', kind: 'acc', unit: 'kg', inc: 2.5, rest: 120,
      cues: ['Knie leicht gebeugt und fest, Rücken gerade', 'Hüfte nach hinten schieben, Stange gleitet am Bein bis knapp unters Knie'],
      video: 'Rumänisches Kreuzheben Ausführung',
      poses: [
        pose({ e: [51, 35], w: [52, 50], props: [{ t: 'plate', at: [53, 52] }] }),
        { h: [75, 37], n: [68, 42], e: [68, 57], w: [67, 71], p: [40, 52], k: [54, 71], a: [50, 92], props: [{ t: 'plate', at: [66, 74] }] },
      ],
    },
    deadbug: {
      name: 'Dead Bug', kind: 'core', unit: '', bw: true, inc: 0, rest: 60, repUnit: 'Wdh./Seite',
      cues: ['Rücken bleibt flach am Boden', 'Gegengleich Arm und Bein langsam strecken, ausatmen'],
      video: 'Dead Bug Übung Ausführung',
      poses: [
        { h: [22, 83], n: [31, 86], e: [31, 72], w: [31, 57], p: [60, 86], k: [60, 64], a: [76, 64], foot: [76, 57] },
        { h: [22, 83], n: [31, 86], e: [17, 82], w: [3, 78], p: [60, 86], k: [78, 80], a: [95, 79], foot: [97, 73],
          e2: [31, 72], w2: [31, 57], k2: [60, 64], a2: [76, 64], foot2: [76, 57] },
      ],
    },
    trapbar: {
      name: 'Kreuzheben (Trap-Bar)', kind: 'main', unit: 'kg', inc: 5, rest: 150, thumb: 0,
      cues: ['Mitte in der Stange stehen, Griffe seitlich', 'Bauch fest, durch die Fersen hochdrücken, oben Hüfte strecken'],
      video: 'Trap Bar Kreuzheben Ausführung',
      poses: [
        { h: [69, 37], n: [63, 43], e: [63, 58], w: [63, 72], p: [42, 64], k: [60, 74], a: [50, 92], props: [{ t: 'plate', at: [62, 77], r: 10 }] },
        pose({ e: [51, 35], w: [51, 50], props: [{ t: 'plate', at: [51, 55], r: 10 }] }),
      ],
    },
    ohp: {
      name: 'Schulterdrücken', kind: 'main', unit: 'kg', inc: 1.25, rest: 120,
      cues: ['Po und Bauch fest, kein Hohlkreuz', 'Stange senkrecht über den Kopf drücken, Kopf danach leicht nach vorn'],
      video: 'Schulterdrücken stehend Langhantel Ausführung',
      poses: [
        pose({ e: [57, 32], w: [57, 18], props: [{ t: 'plate', at: [58, 16], back: true }] }),
        pose({ e: [51, 5], w: [51, -10], props: [{ t: 'plate', at: [51, -11], back: true }] }),
      ],
    },
    latpull: {
      name: 'Latzug', kind: 'acc', unit: 'kg', inc: 2.5, rest: 90,
      cues: ['Oberschenkel unter dem Polster, leicht zurücklehnen', 'Stange zur oberen Brust ziehen, Ellbogen nach unten'],
      video: 'Latzug Ausführung',
      poses: [
        { h: [45, 32], n: [43, 40], e: [46, 25], w: [49, 10], p: [45, 70], k: [66, 70], a: [67, 92],
          props: [{ t: 'box', x: 32, y: 73, w: 24, h: 19 }, { t: 'box', x: 60, y: 61, w: 13, h: 5 }, { t: 'line', from: [49, 10], to: [49, -20], back: true }, { t: 'bar', at: [49, 10] }] },
        { h: [45, 32], n: [43, 40], e: [37, 53], w: [49, 44], p: [45, 70], k: [66, 70], a: [67, 92],
          props: [{ t: 'box', x: 32, y: 73, w: 24, h: 19 }, { t: 'box', x: 60, y: 61, w: 13, h: 5 }, { t: 'line', from: [50, 43], to: [49, -20], back: true }, { t: 'bar', at: [50, 43] }] },
      ],
    },
    lunge: {
      name: 'Ausfallschritte', kind: 'acc', unit: 'kg/Hand', inc: 2, rest: 90, repUnit: 'Wdh./Bein',
      cues: ['Großer Schritt nach vorn, Oberkörper aufrecht', 'Hinteres Knie Richtung Boden, über die vordere Ferse zurück'],
      video: 'Ausfallschritte Kurzhantel Ausführung',
      poses: [
        pose({ e: [50, 35], w: [50, 50], props: [{ t: 'db', at: [50, 53] }] }),
        { h: [50, 32], n: [48, 40], e: [48, 55], w: [48, 69], p: [48, 70], k: [68, 70], a: [70, 92],
          k2: [42, 90], a2: [24, 86], foot2: [30, 92], props: [{ t: 'db', at: [48, 72] }] },
      ],
    },
    farmer: {
      name: "Farmer's Walk", kind: 'carry', unit: 'kg/Hand', inc: 2, rest: 90, repUnit: 'Sek.',
      cues: ['Schwere Kurzhanteln, Schultern tief und hinten', 'Aufrecht, kurze schnelle Schritte, ruhig atmen'],
      video: 'Farmers Walk Ausführung',
      poses: [
        pose({ e: [50, 35], w: [50, 50], props: [{ t: 'db', at: [50, 54] }] }),
        { h: [53, 12], n: [51, 20], e: [51, 35], w: [51, 50], p: [50, 48], k: [57, 71], a: [62, 91],
          k2: [45, 71], a2: [39, 92], props: [{ t: 'db', at: [51, 54] }] },
      ],
    },
    deadlift: {
      name: 'Kreuzheben (Langhantel)', kind: 'main', unit: 'kg', inc: 5, rest: 180, thumb: 0,
      cues: ['Stange über der Fußmitte, Schienbeine fast an der Stange', 'Rücken gerade, Bauch fest, Stange eng am Körper hochziehen, oben Hüfte strecken'],
      video: 'Kreuzheben Langhantel Ausführung',
      poses: [
        { h: [69, 51], n: [62, 56], e: [62, 70], w: [62, 83], p: [38, 70], k: [58, 76], a: [50, 92], props: [{ t: 'plate', at: [62, 85] }] },
        pose({ e: [51, 35], w: [51, 50], props: [{ t: 'plate', at: [51, 52] }] }),
      ],
    },
    pullup: {
      name: 'Klimmzug', kind: 'acc', unit: '', bw: true, inc: 0, rest: 120,
      cues: ['Schulterbreit greifen, Schultern zuerst nach unten ziehen', 'Brust zur Stange, kontrolliert ganz ablassen. Zu schwer: mit Band oder Latzug'],
      video: 'Klimmzug richtig Ausführung',
      poses: [
        { h: [51, 16], n: [50, 24], e: [49, 10], w: [50, -4], p: [50, 52], k: [54, 72], a: [47, 88], foot: [53, 90], props: [{ t: 'bar', at: [50, -4] }] },
        { h: [53, 2], n: [50, 10], e: [40, 13], w: [50, -4], p: [49, 38], k: [56, 58], a: [50, 76], foot: [56, 78], props: [{ t: 'bar', at: [50, -4] }] },
      ],
    },
    inclinedb: {
      name: 'Schrägbankdrücken (Kurzhantel)', kind: 'acc', unit: 'kg/Hand', inc: 2, rest: 120,
      cues: ['Bank auf 30–45 Grad, Schulterblätter zusammen', 'Hanteln seitlich der Brust absenken, über der Schulter zusammendrücken'],
      video: 'Schrägbankdrücken Kurzhantel Ausführung',
      poses: [
        { h: [24, 50], n: [30, 56], e: [20, 66], w: [26, 54], p: [56, 72], k: [72, 70], a: [80, 92], props: [{ t: 'line', from: [16, 50], to: [54, 76], thick: true }, { t: 'box', x: 50, y: 74, w: 14, h: 4 }, { t: 'line', from: [57, 78], to: [57, 92], thick: true }, { t: 'db', at: [26, 52] }] },
        { h: [24, 50], n: [30, 56], e: [38, 43], w: [46, 30], p: [56, 72], k: [72, 70], a: [80, 92], props: [{ t: 'line', from: [16, 50], to: [54, 76], thick: true }, { t: 'box', x: 50, y: 74, w: 14, h: 4 }, { t: 'line', from: [57, 78], to: [57, 92], thick: true }, { t: 'db', at: [46, 28] }] },
      ],
    },
    legpress: {
      name: 'Beinpresse', kind: 'acc', unit: 'kg', inc: 5, rest: 120,
      cues: ['Rücken und Po fest im Polster, Füße schulterbreit auf der Platte', 'Tief runter, ohne dass der Po abhebt, Knie nie ganz durchstrecken'],
      video: 'Beinpresse Ausführung',
      poses: [
        { h: [22, 52], n: [28, 58], e: [36, 70], w: [44, 76], p: [44, 80], k: [56, 58], a: [72, 66], foot: [74, 58], props: [{ t: 'line', from: [14, 48], to: [40, 88], thick: true }, { t: 'line', from: [70, 48], to: [82, 68], thick: true }] },
        { h: [22, 52], n: [28, 58], e: [36, 70], w: [44, 76], p: [44, 80], k: [64, 64], a: [84, 52], foot: [86, 44], props: [{ t: 'line', from: [14, 48], to: [40, 88], thick: true }, { t: 'line', from: [82, 34], to: [94, 54], thick: true }] },
      ],
    },
    hipthrust: {
      name: 'Hip Thrust', kind: 'acc', unit: 'kg', inc: 5, rest: 120,
      cues: ['Schulterblätter auf der Bank, Stange gepolstert auf der Hüfte', 'Mit den Fersen drücken, oben Po fest anspannen, Kinn leicht zur Brust'],
      video: 'Hip Thrust Langhantel Ausführung',
      poses: [
        { h: [22, 57], n: [28, 62], e: [36, 70], w: [44, 76], p: [46, 84], k: [64, 70], a: [66, 92], props: [{ t: 'box', x: 8, y: 64, w: 22, h: 28 }, { t: 'plate', at: [46, 78] }] },
        { h: [22, 57], n: [28, 62], e: [38, 62], w: [48, 58], p: [50, 62], k: [66, 66], a: [68, 92], props: [{ t: 'box', x: 8, y: 64, w: 22, h: 28 }, { t: 'plate', at: [50, 56] }] },
      ],
    },
    facepull: {
      name: 'Face Pulls', kind: 'acc', unit: 'kg', inc: 2.5, rest: 60,
      cues: ['Seil auf Kopfhöhe, leicht zurücklehnen', 'Seil zum Gesicht ziehen, Ellbogen hoch und weit auseinander'],
      video: 'Face Pulls Kabel Ausführung',
      poses: [
        pose({ e: [64, 22], w: [78, 20], props: [{ t: 'line', from: [78, 20], to: [100, 18], back: true }, { t: 'db', at: [78, 20], r: 2.6 }] }),
        pose({ e: [42, 17], w: [58, 12], props: [{ t: 'line', from: [58, 12], to: [100, 18], back: true }, { t: 'db', at: [58, 12], r: 2.6 }] }),
      ],
    },
    curl: {
      name: 'Bizeps-Curls', kind: 'acc', unit: 'kg/Hand', inc: 1, rest: 60,
      cues: ['Ellbogen bleiben am Körper', 'Hantel hochbeugen ohne Schwung, langsam ablassen'],
      video: 'Bizeps Curls Kurzhantel Ausführung',
      poses: [
        pose({ e: [50, 35], w: [51, 50], props: [{ t: 'db', at: [51, 52] }] }),
        pose({ e: [50, 35], w: [62, 24], props: [{ t: 'db', at: [63, 22] }] }),
      ],
    },
    triceps: {
      name: 'Trizepsdrücken (Kabel)', kind: 'acc', unit: 'kg', inc: 2.5, rest: 60,
      cues: ['Ellbogen fest an der Seite', 'Griff nach unten drücken bis die Arme gestreckt sind, langsam zurück'],
      video: 'Trizepsdrücken am Kabel Ausführung',
      poses: [
        pose({ e: [54, 34], w: [63, 25], props: [{ t: 'line', from: [63, 25], to: [66, -20], back: true }, { t: 'bar', at: [63, 25] }] }),
        pose({ e: [54, 34], w: [58, 49], props: [{ t: 'line', from: [58, 49], to: [66, -20], back: true }, { t: 'bar', at: [58, 49] }] }),
      ],
    },
    lateral: {
      name: 'Seitheben', kind: 'acc', unit: 'kg/Hand', inc: 1, rest: 60,
      cues: ['Leicht gebeugte Arme, Schultern tief', 'Hanteln seitlich bis Schulterhöhe heben, langsam senken'],
      video: 'Seitheben Kurzhantel Ausführung',
      poses: [
        pose({ e: [52, 34], w: [54, 48], props: [{ t: 'db', at: [54, 50] }] }),
        pose({ e: [62, 24], w: [75, 22], props: [{ t: 'db', at: [77, 22] }] }),
      ],
    },
    calf: {
      name: 'Wadenheben', kind: 'acc', unit: 'kg', inc: 5, rest: 60,
      cues: ['Fußballen auf einer Kante, Fersen frei', 'Ganz hoch auf die Zehen, oben kurz halten, tief absenken'],
      video: 'Wadenheben stehend Ausführung',
      poses: [
        pose({ props: [{ t: 'box', x: 50, y: 92, w: 18, h: 2.5 }] }),
        { h: [52, 6], n: [50, 14], e: [51, 29], w: [53, 43], p: [50, 42], k: [50, 64], a: [50, 85], foot: [58, 92], props: [{ t: 'box', x: 50, y: 92, w: 18, h: 2.5 }] },
      ],
    },
    legcurl: {
      name: 'Beinbeuger (Maschine)', kind: 'acc', unit: 'kg', inc: 2.5, rest: 60,
      cues: ['Bauch aufs Polster, Hüfte bleibt unten', 'Fersen zum Po ziehen, langsam strecken'],
      video: 'Beinbeuger liegend Ausführung',
      poses: [
        { h: [12, 62], n: [20, 67], e: [22, 80], w: [30, 80], p: [48, 67], k: [70, 67], a: [90, 67], foot: [92, 61], props: [{ t: 'box', x: 8, y: 71, w: 72, h: 4 }, { t: 'line', from: [20, 75], to: [20, 92], thick: true }, { t: 'line', from: [70, 75], to: [70, 92], thick: true }, { t: 'db', at: [90, 64], r: 3 }] },
        { h: [12, 62], n: [20, 67], e: [22, 80], w: [30, 80], p: [48, 67], k: [70, 67], a: [80, 47], foot: [86, 45], props: [{ t: 'box', x: 8, y: 71, w: 72, h: 4 }, { t: 'line', from: [20, 75], to: [20, 92], thick: true }, { t: 'line', from: [70, 75], to: [70, 92], thick: true }, { t: 'db', at: [82, 50], r: 3 }] },
      ],
    },
    plank: {
      name: 'Unterarmstütz (Plank)', kind: 'carry', unit: '', bw: true, inc: 0, rest: 60, repUnit: 'Sek.',
      cues: ['Ellbogen unter den Schultern, Körper eine Linie', 'Po und Bauch fest, ruhig weiteratmen'],
      video: 'Plank Unterarmstütz richtig',
      poses: [
        { h: [18, 72], n: [26, 77], e: [26, 92], w: [40, 92], p: [56, 81], k: [76, 85], a: [94, 89], foot: [96, 93] },
        { h: [18, 72], n: [26, 77], e: [26, 92], w: [40, 92], p: [56, 81], k: [76, 85], a: [94, 89], foot: [96, 93] },
      ],
    },

    pushup: { name: 'Liegestütze', kind: 'core', unit: '', bw: true, inc: 0, rest: 75,
      cues: ['Hände etwas breiter als die Schultern, Körper bildet eine Linie', 'Brust kontrolliert zum Boden, kräftig hochdrücken'], video: 'Liegestütze richtig Ausführung' },
    fly: { name: 'Butterfly (Maschine)', kind: 'acc', unit: 'kg', inc: 2.5, rest: 75,
      cues: ['Brust raus, Ellbogen leicht gebeugt', 'Arme im Bogen zusammenführen, langsam zurück'], video: 'Butterfly Maschine Ausführung' },
    dips: { name: 'Dips', kind: 'core', unit: '', bw: true, inc: 0, rest: 90,
      cues: ['Schultern weg von den Ohren, Oberkörper leicht nach vorn', 'Nur so tief, wie die Schulter es angenehm mitmacht'], video: 'Dips Barren Ausführung' },
    dbrow: { name: 'Kurzhantelrudern (einarmig)', kind: 'acc', unit: 'kg', inc: 2, rest: 75,
      cues: ['Knie und Hand auf der Bank, Rücken gerade', 'Hantel zur Hüfte ziehen, Ellbogen nah am Körper'], video: 'Kurzhantelrudern einarmig Ausführung' },
    backext: { name: 'Rückenstrecker (Hyperextension)', kind: 'core', unit: '', bw: true, inc: 0, rest: 60,
      cues: ['Hüfte an der Polsterkante, Rücken gerade', 'Langsam ab und bis zur geraden Linie hoch, nicht überstrecken'], video: 'Hyperextension Rückenstrecker Ausführung' },
    hammer: { name: 'Hammercurls', kind: 'acc', unit: 'kg', inc: 1, rest: 60,
      cues: ['Daumen zeigen nach oben', 'Ellbogen bleiben am Körper, langsam ablassen'], video: 'Hammercurls Ausführung' },
    ohtri: { name: 'Trizeps über Kopf (Kurzhantel)', kind: 'acc', unit: 'kg', inc: 1, rest: 60,
      cues: ['Hantel mit beiden Händen hinter dem Kopf', 'Ellbogen zeigen nach oben, nur die Unterarme bewegen sich'], video: 'Trizeps Überkopf Kurzhantel Ausführung' },
    legext: { name: 'Beinstrecker (Maschine)', kind: 'acc', unit: 'kg', inc: 2.5, rest: 60,
      cues: ['Knie auf Höhe der Drehachse', 'Oben kurz halten, langsam ablassen'], video: 'Beinstrecker Maschine Ausführung' },
    revfly: { name: 'Reverse Butterfly', kind: 'acc', unit: 'kg', inc: 2.5, rest: 60,
      cues: ['Brust ans Polster, Arme leicht gebeugt', 'Arme nach hinten-außen führen, Schulterblätter zusammen'], video: 'Reverse Butterfly Maschine Ausführung' },
    crunch: { name: 'Crunches', kind: 'core', unit: '', bw: true, inc: 0, rest: 45,
      cues: ['Lendenwirbel bleiben am Boden', 'Oberkörper einrollen, ausatmen, langsam zurück'], video: 'Crunches richtig Ausführung' },
    legraise: { name: 'Beinheben (liegend)', kind: 'core', unit: '', bw: true, inc: 0, rest: 45,
      cues: ['Hände unter dem Po, unterer Rücken bleibt am Boden', 'Beine langsam heben und senken, nicht ablegen'], video: 'Beinheben liegend Ausführung' },
    treadmill: { name: 'Laufband', kind: 'cardio', unit: '', bw: true, inc: 0, rest: 0, repUnit: 'Min.',
      cues: ['Locker starten, du solltest noch sprechen können', 'In den letzten Minuten Tempo oder Steigung leicht erhöhen'], video: 'Laufband Aufwärmen' },
    bike: { name: 'Fahrrad-Ergometer', kind: 'cardio', unit: '', bw: true, inc: 0, rest: 0, repUnit: 'Min.',
      cues: ['Sattel so hoch, dass das Knie unten leicht gebeugt bleibt', 'Gleichmäßig treten, locker atmen'], video: 'Ergometer Aufwärmen' },
    crosstrainer: { name: 'Crosstrainer', kind: 'cardio', unit: '', bw: true, inc: 0, rest: 0, repUnit: 'Min.',
      cues: ['Aufrecht stehen, Arme arbeiten mit', 'Gleichmäßiges Tempo, locker atmen'], video: 'Crosstrainer Aufwärmen' },
    rower: { name: 'Rudergerät', kind: 'cardio', unit: '', bw: true, inc: 0, rest: 0, repUnit: 'Min.',
      cues: ['Erst Beine, dann Oberkörper, dann Arme', 'Zurück in umgekehrter Reihenfolge'], video: 'Rudergerät Technik' },
    stairs: { name: 'Stepper', kind: 'cardio', unit: '', bw: true, inc: 0, rest: 0, repUnit: 'Min.',
      cues: ['Aufrecht bleiben, nicht auf die Griffe stützen', 'Ganzer Fuß auf der Stufe'], video: 'Stepper Aufwärmen' },
  };

  const ln = (a, b, w, cls = 'lb') => `<line class="${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke-width="${w}"/>`;

  function prop(p) {
    switch (p.t) {
      case 'plate': {
        const r = p.r || 9;
        return `<circle class="pp" cx="${p.at[0]}" cy="${p.at[1]}" r="${r}"/><circle class="pf" cx="${p.at[0]}" cy="${p.at[1]}" r="2"/>`;
      }
      case 'db': return `<circle class="pf" cx="${p.at[0]}" cy="${p.at[1]}" r="${p.r || 4.5}"/>`;
      case 'kb': return `<path class="ph" d="M${p.at[0] - 3.5} ${p.at[1] - 3} q3.5 -6 7 0"/><circle class="pf" cx="${p.at[0]}" cy="${p.at[1] + 1}" r="5.5"/>`;
      case 'bench': return `<rect class="pm" x="${p.x1}" y="${p.y}" width="${p.x2 - p.x1}" height="4" rx="1.5"/>${ln([p.x1 + 6, p.y + 4], [p.x1 + 6, 92], 2.4, 'pl')}${ln([p.x2 - 6, p.y + 4], [p.x2 - 6, 92], 2.4, 'pl')}`;
      case 'box': return `<rect class="pm" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="1.5"/>`;
      case 'line': return ln(p.from, p.to, p.thick ? 2.6 : 1.2, 'pl');
      case 'bar': return ln([p.at[0] - 12, p.at[1]], [p.at[0] + 12, p.at[1]], 3, 'pb');
      default: return '';
    }
  }

  function body(q) {
    const props = q.props || [];
    const back = props.filter(p => p.back || p.t === 'bench' || p.t === 'box').map(prop).join('');
    const front = props.filter(p => !(p.back || p.t === 'bench' || p.t === 'box')).map(prop).join('');
    const foot = q.foot || [q.a[0] + 7, q.a[1]];
    let far = '';
    if (q.e2) far += ln(q.n, q.e2, 5, 'lf') + ln(q.e2, q.w2, 5, 'lf');
    if (q.k2) far += ln(q.p, q.k2, 5.5, 'lf') + ln(q.k2, q.a2, 5.5, 'lf') + ln(q.a2, q.foot2 || [q.a2[0] + 7, q.a2[1]], 4, 'lf');
    return back + far +
      ln(q.n, q.p, 7) + ln(q.p, q.k, 6) + ln(q.k, q.a, 6) + ln(q.a, foot, 4.5) +
      ln(q.n, q.e, 5) + ln(q.e, q.w, 5) +
      `<circle class="hd" cx="${q.h[0]}" cy="${q.h[1]}" r="6"/>` + front;
  }

  const FLOOR = '<line class="fl" x1="0" y1="94.5" x2="100" y2="94.5"/>';

  // Two poses with an arrow between them.
  function figureSVG(id) {
    const ex = EX[id];
    if (!ex.poses) return '';
    const [a, b] = ex.poses;
    return `<svg class="fig-ex" viewBox="0 -22 214 120" role="img" aria-label="${ex.name}: Start- und Endposition">
      <g>${FLOOR}${body(a)}</g>
      <path class="ar" d="M100 34 h12 m-4 -4 l4 4 l-4 4"/>
      <g transform="translate(114 0)">${FLOOR}${body(b)}</g>
    </svg>`;
  }

  // Small thumbnail: end pose only.
  function thumbSVG(id) {
    const ex = EX[id];
    if (!ex.poses && ex.kind === 'cardio') return '<svg class="fig-th" viewBox="0 0 100 100" aria-hidden="true"><path class="own" d="M14 52h18l8-16 14 30 8-14h24"/></svg>';
    if (!ex.poses) return '<svg class="fig-th" viewBox="0 0 100 100" aria-hidden="true"><path class="own" d="M28 50h44M22 36v28M14 42v16M78 36v28M86 42v16"/></svg>';
    return `<svg class="fig-th" viewBox="0 -22 100 120" aria-hidden="true">${FLOOR}${body(ex.poses[ex.thumb ?? 1])}</svg>`;
  }

  window.EX = EX;
  window.figureSVG = figureSVG;
  window.thumbSVG = thumbSVG;
})();
