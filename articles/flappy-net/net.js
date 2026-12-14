// A small neural network evaluated straight from its JSON description.
// Neurons are listed in evaluation order; each has a bias, an activation and
// named incoming connections. There is no training code anywhere in this
// project: weights change only when someone edits network.json.
import { INPUTS } from "./game.js";

const ACT = {
  linear: (x) => x,
  relu: (x) => (x > 0 ? x : 0),
  tanh: Math.tanh,
  sigmoid: (x) => 1 / (1 + Math.exp(-x)),
};

export class Net {
  constructor(spec, inputs = INPUTS) {
    this.spec = spec;
    for (const i of spec.inputs) if (!Object.hasOwn(inputs, i)) throw new Error(`unknown input "${i}"`);
    this.read = spec.inputs.map((i) => inputs[i]);
    this.names = [...spec.inputs];
    if (new Set(this.names).size !== this.names.length) throw new Error("an input is listed twice");
    this.neurons = spec.neurons.map((n) => {
      if (!Object.hasOwn(ACT, n.act)) throw new Error(`${n.id}: unknown activation "${n.act}"`);
      if (!Number.isFinite(n.bias)) throw new Error(`${n.id}: bias must be a number`);
      if (this.names.includes(n.id)) throw new Error(`"${n.id}" is defined twice`);
      if (typeof n.in !== "object" || n.in === null) throw new Error(`${n.id}: needs a list of connections called "in"`);
      const from = [], w = [];
      for (const [src, weight] of Object.entries(n.in)) {
        const i = this.names.indexOf(src);
        if (i < 0) throw new Error(`${n.id}: "${src}" is not defined before it`);
        if (!Number.isFinite(weight)) throw new Error(`${n.id}: weight from ${src} must be a number`);
        from.push(i);
        w.push(weight);
      }
      this.names.push(n.id);
      return { act: ACT[n.act], bias: n.bias, from, w };
    });
    if (this.names.at(-1) !== "flap") throw new Error('the last neuron must be "flap"');
    this.values = new Float64Array(this.names.length);
  }

  // Runs the network on a game. Flap when the output neuron is above zero.
  decide(game) {
    const v = this.values;
    let k = 0;
    for (const read of this.read) v[k++] = read(game);
    for (const n of this.neurons) {
      let s = n.bias;
      for (let i = 0; i < n.from.length; i++) s += n.w[i] * v[n.from[i]];
      v[k++] = n.act(s);
    }
    return v[k - 1] > 0;
  }
}
