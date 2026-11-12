import { Link } from "react-router-dom"
import { ContactSection, LegalPage } from "./LegalPage"

/** Privacy policy (spec 0035). Written from what the code does; keep it in step when that changes. */
export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="This page explains what Apexium collects when you use it, why, who helps us run it, and how to delete your data. We keep it short and only describe what the product actually does."
    >
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong className="text-text">Your account:</strong> your name, email address, and profile picture if you sign in with Google, and whether your email is verified.</li>
          <li><strong className="text-text">Your sessions:</strong> while you're signed in, the IP address and browser details of each session, so you can see and end your sessions in Settings.</li>
          <li><strong className="text-text">What you build:</strong> your prompts, chat messages, the sites Apexium generates, your edits, and their saved versions.</li>
          <li><strong className="text-text">Files you upload:</strong> images and files you add to your sites.</li>
          <li><strong className="text-text">Abuse checks:</strong> your IP address and a cleaned up form of your email address, used to limit how often the service can be used and to stop duplicate or throwaway accounts.</li>
        </ul>
      </section>

      <section>
        <h2>Why we use it</h2>
        <p>To sign you in, build and store your sites, publish them when you choose, keep the free tier fair, and keep the service secure. We don't sell your data, and we don't use it for advertising.</p>
      </section>

      <section>
        <h2>Who helps us run Apexium</h2>
        <ul>
          <li><strong className="text-text">AI models through OpenRouter:</strong> your prompts and your site's code are sent to AI models to generate and change your site.</li>
          <li><strong className="text-text">Vercel and Render:</strong> they host the app and its server.</li>
          <li><strong className="text-text">Neon:</strong> it stores our database and your uploaded files.</li>
          <li><strong className="text-text">Google:</strong> only if you choose to sign in with Google.</li>
          <li><strong className="text-text">Our email provider:</strong> it delivers your sign in codes.</li>
        </ul>
      </section>

      <section>
        <h2>What is public</h2>
        <p>Your sites are private until you publish them. A published site has a public link and can appear in the <Link to="/community">community gallery</Link> with its name and your first name. You can unpublish it at any time.</p>
      </section>

      <section>
        <h2>Cookies and local storage</h2>
        <p>Apexium uses only the cookies it needs to keep you signed in. There are no analytics, advertising, or tracking cookies. If that ever changes, we'll ask for your consent first.</p>
        <ul>
          <li><strong className="text-text">Session cookies</strong> (necessary): keep you signed in securely. They can't be read by scripts.</li>
          <li><strong className="text-text">Local storage</strong> (necessary): remembers your theme choice and a prompt you typed before signing in, on your device only.</li>
        </ul>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>We keep your account and sites until you delete them. Deleting a project deletes its versions, messages, and uploaded files. Deleting your account deletes your account data and sessions.</p>
      </section>

      <section>
        <h2>Your choices</h2>
        <ul>
          <li>Change your name and email, end sessions, or delete your account in <Link to="/account/settings">Settings</Link>.</li>
          <li>Delete any site from <Link to="/project">your sites</Link>.</li>
          <li>Unpublish a site at any time from the builder or the editor.</li>
        </ul>
      </section>

      <ContactSection />
    </LegalPage>
  )
}
