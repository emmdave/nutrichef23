import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, Contact, Decide, Fill, LegalDocument, Term, type LegalSection } from "@/components/legal/legal-document";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Privacy policy · NutriChef" };

// DRAFT: written to the Nigeria Data Protection Act 2023 (NDPA) and the NDPC's General Application and
// Implementation Directive 2025 (GAID). A Nigerian lawyer must review it before launch. Keep it in
// step with the app: if a feature starts collecting or sharing something new, add it here.

const linkCls = "font-semibold text-primary underline-offset-2 hover:underline";

const sections: LegalSection[] = [
  {
    id: "who-we-are",
    title: "Who we are",
    body: (
      <>
        <p>
          NutriChef is run by <Fill value={COMPANY.legalName} /> (RC <Fill value={COMPANY.rcNumber} />), of{" "}
          <Fill value={COMPANY.address} /> (&quot;NutriChef&quot;, &quot;we&quot;, &quot;us&quot;). We are the data
          controller for the personal data described in this policy, under the Nigeria Data Protection Act 2023 (the
          &quot;NDPA&quot;).
        </p>
        <p>
          This policy covers everyone who uses NutriChef: customers, home chefs, Fruit &amp; Blend vendors, riders,
          dietitians, and people who apply to become one of them.
        </p>
      </>
    ),
  },
  {
    id: "what-we-collect",
    title: "What we collect",
    body: (
      <>
        <p>We only collect what we need to run the service. Depending on how you use NutriChef, that is:</p>
        <Bullets>
          <li>
            <Term>Account details:</Term> your name, email address, phone number and the roles you hold.
          </li>
          <li>
            <Term>Delivery details:</Term> the addresses you save, your delivery area and the map point of each
            address, and any delivery notes you add.
          </li>
          <li>
            <Term>Orders and bookings:</Term> what you order, from whom, prices, fees, delivery times, the delivery
            code, reviews you leave, and dietitian appointments you book or cancel.
          </li>
          <li>
            <Term>Payments:</Term> payment status and references. Card and bank payments are handled by our payment
            provider; we never see or store your full card number.
          </li>
          <li>
            <Term>Health information</Term> (see section 4): your health goals, foods you avoid, anything you tell a
            dietitian, meal plans, and food photos or questions you give Nutri.
          </li>
          <li>
            <Term>Messages:</Term> chats between you and your dietitian, and messages you send our support team.
          </li>
          <li>
            <Term>Partner details</Term> (chefs, vendors, riders, dietitians): identity and verification documents
            (for example a government ID, food handler or health certificate, practising licence, vehicle papers),
            kitchen or shop address, opening hours, menu and stock, bank account for payouts, and earnings.
          </li>
          <li>
            <Term>Rider location:</Term> while a rider is online in the rider app, their location every few seconds,
            so we can offer nearby deliveries and show customers where their order is. We do not track riders when
            they are offline.
          </li>
          <li>
            <Term>Technical data:</Term> sign-in records, device and browser type, IP address and error logs, used to
            keep accounts secure and fix problems.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "how-we-use",
    title: "How we use it, and our legal basis",
    body: (
      <>
        <p>The NDPA requires a lawful basis for each use. Ours are:</p>
        <Bullets>
          <li>
            <Term>To provide the service you asked for</Term> (performance of a contract): creating your account,
            placing and delivering orders, booking consultations, paying partners, and support.
          </li>
          <li>
            <Term>With your consent:</Term> collecting and using health information, sharing it with a dietitian you
            choose, and Nutri features that read your health goals. You can withdraw consent at any time (see section
            9); this does not affect what was done before.
          </li>
          <li>
            <Term>To meet legal duties:</Term> keeping tax and accounting records, checking that partners are
            qualified, and answering lawful requests from regulators, courts or the police.
          </li>
          <li>
            <Term>For our legitimate interests</Term>, where these don&apos;t override your rights: preventing fraud
            and abuse, keeping the platform safe, and improving the app using usage data.
          </li>
        </Bullets>
        <p>
          We do not sell your personal data, and we do not use it for third-party advertising.
        </p>
      </>
    ),
  },
  {
    id: "health",
    title: "Your health information",
    body: (
      <>
        <p>
          Health information is &quot;sensitive personal data&quot; under the NDPA. We collect it only with your
          explicit consent and protect it more strictly than anything else:
        </p>
        <Bullets>
          <li>
            Your health goals and foods you avoid are visible to you only. Our staff and admins cannot see them in the
            app.
          </li>
          <li>
            A dietitian sees your health information only if you switch on sharing for that dietitian. You can switch
            it off at any time on the appointment.
          </li>
          <li>
            Chats between you and your dietitian are visible to the two of you. Our support team cannot read them.
          </li>
          <li>
            A dietitian&apos;s private notes about you are visible to that dietitian only, not to other dietitians or
            to NutriChef staff.
          </li>
          <li>
            When you order food, chefs and vendors see what you ordered and any note you add, not your health profile.
          </li>
        </Bullets>
        <p>
          We may need to access health-related records without your consent only where the law requires it (for
          example a court order) or to protect someone&apos;s life in an emergency.
        </p>
      </>
    ),
  },
  {
    id: "nutri",
    title: "Nutri, our AI assistant",
    body: (
      <>
        <p>
          Nutri uses an artificial intelligence service to answer food questions, estimate the calories in a meal photo
          and suggest meal plans. What you type or upload to Nutri, together with the health goals you have saved, is
          sent to our AI provider (<Decide>[AI provider name and country]</Decide>) to produce an answer. Our contract
          with the provider does not allow it to use your data to train its models.{" "}
          <Decide>[Confirm with the chosen provider.]</Decide>
        </p>
        <p>
          Nutri does not make decisions about you that have legal or similarly significant effects. It gives general
          information, not medical advice: questions about a medical condition are passed to a human dietitian.
        </p>
      </>
    ),
  },
  {
    id: "sharing",
    title: "Who we share it with",
    body: (
      <>
        <p>We share personal data only as needed to deliver the service:</p>
        <Bullets>
          <li>
            <Term>Chefs and vendors</Term> get your first name, your order and your note to the kitchen.
          </li>
          <li>
            <Term>Riders</Term> get your name, phone number and delivery address for the order they are carrying.
          </li>
          <li>
            <Term>Customers</Term> see a partner&apos;s public profile (name, photo, area, menu, rating) and, during a
            delivery, the rider&apos;s name, phone number, vehicle type and position on the map.
          </li>
          <li>
            <Term>Dietitians</Term> get your booking details, your chat, and your health information only if you share
            it.
          </li>
          <li>
            <Term>Service providers</Term> that work for us under contract: cloud hosting and database (Supabase),
            website hosting (<Decide>[hosting provider]</Decide>), payments (Monnify, by Moniepoint), email and SMS
            delivery (<Decide>[email/SMS provider]</Decide>) and the AI provider for Nutri. They may only use the data
            to provide their service to us.
          </li>
          <li>
            <Term>Authorities</Term>, such as the Nigeria Data Protection Commission (NDPC), tax authorities, courts or
            the police, when the law requires it.
          </li>
          <li>
            <Term>A buyer or successor</Term>, if NutriChef is sold or merged, under the same protections.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "transfers",
    title: "Data stored outside Nigeria",
    body: (
      <p>
        Our database is hosted in the European Union (Ireland), and some of our providers process data in other
        countries. The NDPA allows this where the destination offers adequate protection or appropriate safeguards are
        in place, such as contracts that bind the provider to NDPA-level protection. We rely on{" "}
        <Decide>[adequacy / standard contractual clauses: lawyer to confirm]</Decide>. You can ask us for details of the
        safeguards for any transfer.
      </p>
    ),
  },
  {
    id: "retention",
    title: "How long we keep it",
    body: (
      <>
        <p>We keep personal data only as long as we need it:</p>
        <Bullets>
          <li>Account, addresses and health information: until you delete your account.</li>
          <li>
            Order, payment and payout records: for as long as tax and accounting law requires, currently{" "}
            <Decide>[6]</Decide> years. When you delete your account, your name, address and notes are removed from
            these records.
          </li>
          <li>
            Partner verification documents: while you are a partner, then <Decide>[2]</Decide> years after you leave.
          </li>
          <li>
            Rider location points: <Decide>[30]</Decide> days, except where linked to a reported problem.
          </li>
          <li>
            Support messages and security logs: <Decide>[12]</Decide> months.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your rights",
    body: (
      <>
        <p>Under the NDPA you have the right to:</p>
        <Bullets>
          <li>be told how we use your data (this policy);</li>
          <li>get a copy of the data we hold about you;</li>
          <li>have wrong or incomplete data corrected;</li>
          <li>
            have your data deleted. Customers can do this themselves in{" "}
            <Link href="/profile/delete" className={linkCls}>
              Profile → Delete account
            </Link>
            ;
          </li>
          <li>restrict or object to how we use your data, including for our legitimate interests;</li>
          <li>receive your data in a common, machine-readable format, or have it sent to another service;</li>
          <li>withdraw consent at any time, for example by removing your health profile or switching off sharing;</li>
          <li>not be subject to decisions based solely on automated processing that significantly affect you.</li>
        </Bullets>
        <p>
          To use any of these rights, email <Fill value={COMPANY.privacyEmail} />. We may ask you to prove who you are.
          We will reply within <Decide>[30]</Decide> days and won&apos;t charge you unless a request is clearly
          excessive.
        </p>
        <p>
          If you are unhappy with how we handled your data, you can complain to the Nigeria Data Protection Commission
          (ndpc.gov.ng). We&apos;d appreciate the chance to put it right first.
        </p>
      </>
    ),
  },
  {
    id: "security",
    title: "How we protect it",
    body: (
      <>
        <p>
          Data is encrypted in transit and at rest. Access inside the app is limited by role, so each person sees only
          what their job needs, and admin actions are recorded in an audit log. Verification documents are stored
          privately and opened only through short-lived links, and every view is logged.
        </p>
        <p>
          If a personal data breach is likely to put your rights at risk, we will notify the NDPC within 72 hours of
          becoming aware of it and tell you without undue delay, with what happened and what you can do.
        </p>
      </>
    ),
  },
  {
    id: "children",
    title: "Children",
    body: (
      <p>
        NutriChef is for people aged 18 and over. We do not knowingly collect data from anyone under 18. If you believe
        a child has signed up, contact us and we will delete the account.
      </p>
    ),
  },
  {
    id: "cookies",
    title: "Cookies",
    body: (
      <p>
        We use only the cookies needed to keep you signed in and secure. We do not use advertising or tracking
        cookies. If that changes, we will update this policy and ask for your consent first.
      </p>
    ),
  },
  {
    id: "changes",
    title: "Changes to this policy",
    body: (
      <p>
        We will post any changes here with a new effective date. If a change is significant, we will tell you in the
        app or by email before it applies.
      </p>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    body: <Contact />,
  },
];

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy policy"
      href="/legal/privacy"
      intro={
        <p>
          This policy explains what personal data NutriChef collects, why, who sees it, and the rights you have under
          the Nigeria Data Protection Act 2023. In short: we collect what we need to cook, deliver and connect you with
          a dietitian; your health information stays private unless you choose to share it; and we never sell your
          data.
        </p>
      }
      sections={sections}
    />
  );
}
