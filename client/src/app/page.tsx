import Link from "next/link";
import { Brand } from "@/components/Brand";

export default function LandingPage() {
  return (
    <>
      <header className="site-header">
        <Brand />
        <nav className="site-header__nav">
          <a href="#how-it-works">How it works</a>
          <a href="#live-event">Live event</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="site-header__links">
          <Link className="btn btn--ghost btn--small" href="/login">
            Log in
          </Link>
          <Link className="btn btn--small" href="/register">
            Create account
          </Link>
        </div>
      </header>

      <section className="hero">
        <p className="hero__kicker">Oura sleep events</p>
        <h1 className="hero__title">Win real cash by sleeping</h1>
        <p className="hero__lede">
          Join an event, hit the goal every night, and split the prize pool with everyone who
          finishes. Bedtime, duration, and score come straight from Oura.
        </p>
        <div className="hero__actions">
          <Link className="btn" href="/register">
            Start a private group
          </Link>
          <Link className="btn btn--ghost" href="/login">
            I already have an account
          </Link>
        </div>
        <p className="hero__proof">Loved by people who’d rather get paid than guilt-tripped.</p>
      </section>

      <div className="metrics">
        <div>
          <p className="metric__label">You vs the goal</p>
          <p className="metric__value">No ranking</p>
        </div>
        <div>
          <p className="metric__label">Scorekeeper</p>
          <p className="metric__value">Oura</p>
        </div>
        <div>
          <p className="metric__label">Finishers get</p>
          <p className="metric__value">100%</p>
        </div>
        <div>
          <p className="metric__label">Paid events</p>
          <p className="metric__value">18+</p>
        </div>
      </div>

      <section className="band" id="how-it-works">
        <p className="band__kicker">How it works</p>
        <h2 className="band__title">Put your money where your nights are</h2>
        <p className="band__lede">
          No bets, no odds, no luck. Whether you finish is entirely up to you, and everyone who
          does gets paid.
        </p>
        <div className="steps">
          <article className="step">
            <p className="step__num">01</p>
            <h3 className="step__title">Join and put your stake in</h3>
            <p className="step__body">
              Pick an event with a length and goals that suit you, then pay the entry fee to
              claim your spot. Your stake goes straight into the prize pool.
            </p>
          </article>
          <article className="step">
            <p className="step__num">02</p>
            <h3 className="step__title">Hit the goal, every night</h3>
            <p className="step__body">
              Sleep the way the event asks — bedtime, duration, score, or any mix. Sleepa reads
              the night from Oura, so nothing is typed in and nothing is guessed.
            </p>
          </article>
          <article className="step">
            <p className="step__num">03</p>
            <h3 className="step__title">Winners split the pool</h3>
            <p className="step__body">
              Finish every night and share the prize pool with the other finishers. Miss a night
              and you don’t qualify. If nobody finishes, the pool is refunded.
            </p>
          </article>
        </div>
      </section>

      <section className="band band--center" id="live-event">
        <p className="band__kicker">Open now</p>
        <h2 className="band__title">Jump into a live event</h2>
        <p className="band__lede">
          There is a stake on the line. Same rules as a house event: pay in, hit the boxes,
          split with whoever finishes.
        </p>
        <article className="challenge challenge--hero">
          <div className="challenge__top">
            <span className="tag tag--live">Open now</span>
            <span className="challenge__pool">$40 prize pool</span>
          </div>
          <h3 className="challenge__title">Last night, $10 in</h3>
          <p className="challenge__meta">1 night · in bed by 11 · 7h · 75+</p>
          <p className="challenge__joined">4 joined · finishers split $20 in this example</p>
        </article>
        <div className="example example--nested">
          <h3 className="example__title">How that night paid out</h3>
          <div className="example__row example__row--win">
            <span>Ana · 10:15pm · 7.5h · 88</span>
            <span>hit</span>
            <span className="example__edge">splits $20</span>
          </div>
          <div className="example__row example__row--win">
            <span>Ben · 10:40pm · 7.2h · 82</span>
            <span>hit</span>
            <span className="example__edge">splits $20</span>
          </div>
          <div className="example__row">
            <span>Cam · 10:00pm · 7.1h · 68</span>
            <span>missed score</span>
            <span className="example__edge">loses $10</span>
          </div>
          <div className="example__row">
            <span>Dee · 1:10am · 5h · 84</span>
            <span>missed bedtime + length</span>
            <span className="example__edge">loses $10</span>
          </div>
        </div>
      </section>

      <section className="band band--narrow">
        <p className="quote">Putting something on the line is the most powerful motivator there is.</p>
      </section>

      <section className="band">
        <p className="band__kicker">Why it works</p>
        <h2 className="band__title">Accountability beats willpower</h2>
        <p className="band__lede">
          Sleepa isn’t gambling. It’s a commitment device: the stake keeps you honest, and the
          outcome stays in your hands.
        </p>
        <div className="features">
          <article className="feature">
            <h3 className="feature__title">Skill, not luck</h3>
            <p className="feature__body">
              You are not ranked against anyone. If four people enter and two finish, those two
              split the whole pot. Sleep the goal and you win.
            </p>
          </article>
          <article className="feature">
            <h3 className="feature__title">Oura verified</h3>
            <p className="feature__body">
              Sleepa reads bedtime, duration, and score from the ring. Manually entered nights
              never count, so the playing field stays honest.
            </p>
          </article>
          <article className="feature">
            <h3 className="feature__title">Check the boxes</h3>
            <p className="feature__body">
              Each event picks when you sleep, how long you sleep, and/or your Oura score. Hit
              every checked goal, every night of the event.
            </p>
          </article>
          <article className="feature">
            <h3 className="feature__title">Built to be fair</h3>
            <p className="feature__body">
              Paid events are 18+, kept low-stakes on purpose, and every rule is shown up front
              before you join. Play for the goal, not the gamble.
            </p>
          </article>
        </div>
      </section>

      <section className="band band--narrow" id="faq">
        <h2 className="band__title">Questions, answered</h2>
        <div className="faq">
          <details className="faq__item" open>
            <summary>Is Sleepa gambling?</summary>
            <p>
              No. There’s no element of chance. Whether you finish is determined entirely by
              your own night: you either hit the event’s goals or you don’t. Every participant
              who completes the event gets paid.
            </p>
          </details>
          <details className="faq__item">
            <summary>How do I get paid?</summary>
            <p>
              Public events settle into your in-app wallet. Private house events keep a running
              tab you can settle on Venmo or Cash App when you’re done.
            </p>
          </details>
          <details className="faq__item">
            <summary>What does it cost?</summary>
            <p>
              When you join, you pay the entry fee, which goes straight into the prize pool.
              Finishers split 100% of that pool. Miss a night and you simply don’t qualify.
            </p>
          </details>
          <details className="faq__item">
            <summary>Do I need an Oura ring?</summary>
            <p>
              Yes. Events read bedtime, duration, and score from Oura. Nights are never typed
              in, so a connected ring is required to join.
            </p>
          </details>
          <details className="faq__item">
            <summary>Who can use Sleepa?</summary>
            <p>
              Paid, skill-based events are for users 18 and older. Availability depends on the
              laws where you live.
            </p>
          </details>
        </div>
      </section>

      <section className="cta-band">
        <h2 className="cta-band__title">Your next night could pay you back</h2>
        <p className="cta-band__lede">
          Put something on the line, hit the goal, and get paid for following through.
        </p>
        <Link className="btn" href="/register">
          Create account
        </Link>
      </section>

      <footer className="site-footer">
        <div className="site-footer__inner">
          <div className="site-footer__brand">
            <Brand />
            <p>Skill-based sleep events. Put something on the line, hit your goal, and get paid for following through.</p>
          </div>
          <div className="site-footer__col">
            <h2>Product</h2>
            <a href="#how-it-works">How it works</a>
            <a href="#live-event">Live event</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="site-footer__col">
            <h2>Account</h2>
            <Link href="/login">Log in</Link>
            <Link href="/register">Create account</Link>
          </div>
          <div className="site-footer__col">
            <h2>Rules</h2>
            <p>18+ skill-based events. Oura is the only scorekeeper. Finishers split the pool.</p>
          </div>
        </div>
        <p className="site-footer__note">
          Paid events are skill-based and available to eligible users aged 18 and older. Sleepa is
          not a game of chance. Only stake what you can comfortably afford.
        </p>
      </footer>
    </>
  );
}
