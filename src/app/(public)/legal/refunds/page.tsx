import type { Metadata } from "next";
import { Bullets, Contact, Decide, Fill, LegalDocument, Term, type LegalSection } from "@/components/legal/legal-document";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Refund policy · NutriChef" };

// DRAFT: must match how the app behaves (kitchen decline / ops cancel set refund_status 'pending';
// appointments cancel up to 2 hours before; dietitian no-show window 15 minutes). A Nigerian lawyer must
// review it before launch. Time limits in [brackets] are kobi's to decide.

const sections: LegalSection[] = [
  {
    id: "food-full",
    title: "Food orders: when you get a full refund",
    body: (
      <>
        <p>You get your whole payment back, including delivery and service fees, if:</p>
        <Bullets>
          <li>the kitchen declines your order or doesn&apos;t accept it in time;</li>
          <li>we cancel your order, for example because no rider could be found or the kitchen closed;</li>
          <li>you ask support to cancel before the kitchen has accepted the order;</li>
          <li>your order never arrives, through no fault of yours;</li>
          <li>you were charged more than once, or charged for an order that failed.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "food-problem",
    title: "Food orders: something wrong with your order",
    body: (
      <>
        <p>
          If items are missing, you got the wrong dish or blend, the food is spoiled or unsafe to eat, or the order
          arrived more than <Decide>[60 minutes]</Decide> after the latest estimate, tell us within{" "}
          <Decide>[2 hours]</Decide> of delivery through support. A photo helps us sort it out quickly.
        </p>
        <p>
          We will refund the affected items, or the whole order if it couldn&apos;t reasonably be eaten. Giving the rider
          your delivery code does not stop you reporting a problem with the food.
        </p>
        <p>
          If you think the food made you ill, contact us straight away and seek medical help if you need it. We will
          investigate with the kitchen.
        </p>
      </>
    ),
  },
  {
    id: "food-none",
    title: "Food orders: when we can't refund",
    body: (
      <>
        <p>We usually can&apos;t refund an order when:</p>
        <Bullets>
          <li>you change your mind after the kitchen has accepted it and started cooking;</li>
          <li>you simply don&apos;t like the taste, when the dish was as described;</li>
          <li>
            the rider couldn&apos;t deliver because the address was wrong or nobody answered after{" "}
            <Decide>[10 minutes]</Decide> of trying to reach you;
          </li>
          <li>an allergy or diet need wasn&apos;t mentioned in your order note.</li>
        </Bullets>
        <p>We look at each case fairly, and may still offer a partial refund.</p>
      </>
    ),
  },
  {
    id: "consultations",
    title: "Dietitian consultations",
    body: (
      <Bullets>
        <li>
          <Term>You cancel at least 2 hours before the start:</Term> full refund. You can do this yourself in
          Appointments.
        </li>
        <li>
          <Term>You cancel less than 2 hours before, or don&apos;t join within 15 minutes of the start:</Term> no refund,
          because the dietitian kept the time free for you.
        </li>
        <li>
          <Term>The dietitian cancels or doesn&apos;t turn up:</Term> full refund, or a new time if you prefer.
        </li>
        <li>
          <Term>A technical problem on our side stops the session:</Term> full refund or a new time.
        </li>
      </Bullets>
    ),
  },
  {
    id: "how",
    title: "How refunds are paid",
    body: (
      <>
        <p>
          Refunds go back to the card or bank account you paid with, through our payment provider Monnify. Once we
          approve a refund, it normally reaches you within <Decide>[5 to 10 working days]</Decide>, depending on your
          bank. We will tell you in the app when it has been sent.
        </p>
        <p>
          Partners: when a customer is refunded because of a problem with your food, delivery or session, the refunded
          amount is not paid out to you. If you disagree, contact support and we will review it with you.
        </p>
      </>
    ),
  },
  {
    id: "ask",
    title: "How to ask for a refund",
    body: (
      <>
        <p>
          Contact support at <Fill value={COMPANY.supportEmail} /> or <Fill value={COMPANY.supportPhone} /> with your
          order or booking number and what went wrong. We aim to reply within <Decide>[48 hours]</Decide>.
        </p>
        <p>
          This policy doesn&apos;t affect your rights under the Federal Competition and Consumer Protection Act 2018. If
          you are not happy with our decision, you can contact the Federal Competition and Consumer Protection
          Commission.
        </p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Contact us",
    body: <Contact />,
  },
];

export default function RefundsPage() {
  return (
    <LegalDocument
      title="Refund policy"
      href="/legal/refunds"
      intro={
        <p>
          When something goes wrong with an order or a consultation, we want to put it right quickly. This page explains
          when you get your money back, how much, and how long it takes.
        </p>
      }
      sections={sections}
    />
  );
}
