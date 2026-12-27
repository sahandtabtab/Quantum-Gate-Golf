import { Tex } from "./Tex";

export const LarmorHz = () => <Tex source={String.raw`\omega_0/(2\pi)`}>ω₀/(2π)</Tex>;
export const Hamiltonian = () => <Tex source={String.raw`H(t)=-\mathbf b(t)\cdot\boldsymbol\sigma/2,\quad\hbar=1`}>H(t) = −b(t)·σ/2, ℏ = 1</Tex>;
export const Equation = () => <Tex source={String.raw`\dot{\mathbf M}(t)=\mathbf M(t)\times\mathbf b(t)`}>Ṁ(t) = M(t) × b(t)</Tex>;
