import { gateForName, isCustomRotationGate, puzzleCases, STANDARD_GATES, type Complex, type Puzzle } from "./quantum";

const namedGates = new Set(["I", "X", "Y", "Z", "H", "S", "SDG", "T", "TDG"]);
const filename = "qubit_golf.py";

function numberLiteral(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Circuit data must be finite.");
  return String(value);
}

function amplitude({ re, im }: Complex) {
  if (im === 0) return numberLiteral(re);
  if (re === 0) return numberLiteral(im) + "j";
  return `${numberLiteral(re)} ${im < 0 ? "-" : "+"} ${numberLiteral(Math.abs(im))}j`;
}

function angleLiteral(angle: number) {
  const sign = angle < 0 ? "-" : "";
  switch (Math.abs(angle)) {
    case Math.PI: return sign + "np.pi";
    case Math.PI / 2: return sign + "np.pi / 2";
    case Math.PI / 4: return sign + "np.pi / 4";
    case 2 * Math.PI: return sign + "2 * np.pi";
    default: return numberLiteral(angle);
  }
}

// The only interpolated names are local constants or numbered rotations.
// Circuit names, probe labels and raw custom gate text never enter the program.
export function pythonScript(puzzle: Puzzle, gates: string[]): string {
  const inputs = puzzleCases(puzzle).map(({ startState }) => `    [${startState.map(amplitude).join(", ")}],`);
  const operations = gates.map((name, index) => {
    const gate = gateForName(name);
    if (!gate) throw new Error("Unknown circuit gate.");
    const label = isCustomRotationGate(name) ? `R${index + 1}` : gate.name;
    if (!isCustomRotationGate(name) && !Object.hasOwn(STANDARD_GATES, label)) throw new Error("Unknown circuit gate.");
    // Keep standard gates' full U(2) phase. A physical π pulse about X is
    // −iX, which differs from the textbook X in its complex amplitudes.
    if (!puzzle.robust && namedGates.has(label)) return `    ("${label}", ${label}),`;
    const { axis, angle } = gate.rotation;
    return `    ("${label}", pulse([${axis.map(numberLiteral).join(", ")}], ${angleLiteral(angle)})),`;
  });

  return `"""Qubit Golf single-qubit circuit.

Install NumPy with python -m pip install numpy
Run with python ${filename}
"""

import numpy as np

EPSILON = ${puzzle.robust ? "0.1" : "0.0"}  # Fractional pulse-length error shared by all pulses
I = np.eye(2, dtype=complex)
X = np.array([[0, 1], [1, 0]], dtype=complex)
Y = np.array([[0, -1j], [1j, 0]], dtype=complex)
Z = np.diag([1, -1])
H = (X + Z) / np.sqrt(2)
S = np.diag([1, 1j])
T = np.diag([1, np.exp(1j * np.pi / 4)])
SDG = S.conj().T
TDG = T.conj().T
PAULI = (X, Y, Z)


def pulse(axis, angle):
    """Rotate about a Cartesian axis through a signed angle in radians."""
    x, y, z = np.asarray(axis) / np.linalg.norm(axis)
    half = angle * (1 + EPSILON) / 2
    return np.cos(half) * I - 1j * np.sin(half) * (x * X + y * Y + z * Z)


# Each row holds the complex amplitudes of |0> and |1> for one input.
INPUTS = np.array([
${inputs.join("\n")}
], dtype=complex)

# Top to bottom in play order. Each new gate multiplies on the left.
GATES = [
${operations.join("\n")}
]


def circuit():
    unitary = I.copy()
    for _, gate in GATES:
        unitary = gate @ unitary
    return unitary


def bloch(state):
    return np.array([np.vdot(state, op @ state).real for op in PAULI])


def bloch_rotation(unitary):
    """The columns show where the x, y and z axes end up."""
    adjoint = unitary.conj().T
    return np.array([
        [np.trace(a @ unitary @ b @ adjoint).real / 2 for b in PAULI]
        for a in PAULI
    ])


if __name__ == "__main__":
    np.set_printoptions(precision=8, suppress=True)
    U = circuit()
    print("Gates", " -> ".join(name for name, _ in GATES))
    print("Unitary", U, sep="\\n")
    print("Bloch rotation", bloch_rotation(U), sep="\\n")
    for index, initial in enumerate(INPUTS, 1):
        final = U @ initial
        print("\\nInput", index, initial)
        print("Output amplitudes", final)
        print("Bloch vector", bloch(final))
`;
}

export function ExportPython({ puzzle, gates }: { puzzle: Puzzle; gates: string[] }) {
  function download() {
    const file = new Blob([pythonScript(puzzle, gates)], { type: "text/x-python;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <button type="button" className="quiet" disabled={!gates.length} onClick={download}
      title="Download the draft and its input states as a NumPy script">
      Export Python
    </button>
  );
}
