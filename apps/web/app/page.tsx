import { LandingPicker } from "../components/LandingPicker";

export default function Landing() {
  return (
    <main className="page">
      <section className="hero">
        <h1 className="hero-title">Send a pixel party</h1>
        <p className="lede">
          Pick an occasion, a scenery and a character. Add a name, a message, a lock and a reward. Watch your card come alive before you pay, then share one
          permanent link.
        </p>
      </section>
      <LandingPicker />
    </main>
  );
}
