import type { Metadata } from "next";
import Link from "next/link";
import { Bullets, Contact, Decide, Fill, LegalDocument, Term, type LegalSection } from "@/components/legal/legal-document";
import { COMPANY } from "@/lib/legal/company";

export const metadata: Metadata = { title: "Terms of use · NutriChef" };

// DRAFT: terms for a Lagos food, delivery and dietitian marketplace. A Nigerian lawyer must review them
// before launch, in particular sections 12 (liability), 14 (disputes) and the partner terms in section 9.

const linkCls = "font-semibold text-primary underline-offset-2 hover:underline";

const sections: LegalSection[] = [
  {
    id: "agreement",
    title: "These terms",
    body: (
      <>
        <p>
          These terms are an agreement between you and <Fill value={COMPANY.legalName} /> (RC{" "}
          <Fill value={COMPANY.rcNumber} />, &quot;NutriChef&quot;, &quot;we&quot;, &quot;us&quot;). By creating an
          account or using NutriChef you accept them. If you don&apos;t agree, please don&apos;t use the app.
        </p>
        <p>
          Our{" "}
          <Link href="/legal/privacy" className={linkCls}>
            privacy policy
          </Link>{" "}
          and{" "}
          <Link href="/legal/refunds" className={linkCls}>
            refund policy
          </Link>{" "}
          form part of these terms. Nothing in them takes away rights you have under the Federal Competition and
          Consumer Protection Act 2018 or other Nigerian law that cannot be excluded.
        </p>
      </>
    ),
  },
  {
    id: "service",
    title: "What NutriChef is",
    body: (
      <>
        <p>
          NutriChef is a marketplace in Lagos. It connects customers with verified home chefs and Fruit &amp; Blend
          vendors who prepare food, riders who deliver it, and licensed dietitians who give consultations by chat. It
          also offers Nutri, an AI assistant for general food and nutrition questions.
        </p>
        <p>
          Chefs, vendors, riders and dietitians (&quot;partners&quot;) are independent businesses or professionals, not
          our employees. We check their documents before they can take orders, set rules they must follow, take
          payment and pay them, and step in when something goes wrong. Each partner is responsible for the food or
          service they provide.
        </p>
      </>
    ),
  },
  {
    id: "accounts",
    title: "Your account",
    body: (
      <Bullets>
        <li>You must be at least 18 to use NutriChef.</li>
        <li>Give accurate details, and keep your phone number and email up to date so orders can reach you.</li>
        <li>
          You sign in with a one-time code sent to your email. Don&apos;t share codes; you are responsible for activity
          on your account. Tell us at once if you think someone else has used it.
        </li>
        <li>One person, one account. You can hold several roles on it (for example customer and chef).</li>
        <li>
          You can delete your account at any time in{" "}
          <Link href="/profile/delete" className={linkCls}>
            Profile → Delete account
          </Link>
          .
        </li>
      </Bullets>
    ),
  },
  {
    id: "orders",
    title: "Ordering food and blends",
    body: (
      <>
        <Bullets>
          <li>
            <Term>Prices.</Term> All prices are in Naira and set by the chef or vendor. At checkout you see the food
            price, a delivery fee based on distance and a service fee, and you pay the total shown. Nothing is added
            afterwards.
          </li>
          <li>
            <Term>Acceptance.</Term> Your order is a request until the kitchen accepts it. If the kitchen declines it or
            doesn&apos;t answer in time, the order is cancelled and you get a full refund.
          </li>
          <li>
            <Term>Allergies and diets.</Term> Chefs list main ingredients, but home kitchens handle many foods and we
            can&apos;t guarantee a dish is free of any allergen. If you have an allergy, tell the kitchen in your order
            note and don&apos;t order if you are unsure. Calorie figures are estimates.
          </li>
          <li>
            <Term>Delivery times</Term> are estimates. Lagos traffic and weather can cause delays.
          </li>
          <li>
            <Term>Delivery code.</Term> Each order has a 4-digit code. Give it to the rider only when you have the
            order in your hands: giving the code confirms the order was delivered. Someone must be available at the
            address you gave; if the rider can&apos;t reach you, see the refund policy.
          </li>
          <li>
            <Term>Cancelling.</Term> Once a kitchen has accepted your order it starts cooking, so it can&apos;t be
            cancelled in the app. Contact support and we&apos;ll help where we can.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "consultations",
    title: "Dietitian consultations",
    body: (
      <Bullets>
        <li>
          Dietitians on NutriChef have shown us a current practising licence. Consultations take place by chat in the
          app, at the time you book.
        </li>
        <li>
          You can cancel up to 2 hours before the start for a full refund. After that, or if you don&apos;t join within
          15 minutes of the start, the booking is not refunded.
        </li>
        <li>
          Consultations are not an emergency service. If you are unwell or think you have a medical emergency, call 112
          or go to the nearest hospital.
        </li>
        <li>
          Advice from a dietitian is their own professional advice, given under their own licence. It does not replace
          care from your doctor.
        </li>
      </Bullets>
    ),
  },
  {
    id: "nutri",
    title: "Nutri is not medical advice",
    body: (
      <>
        <p>
          Nutri is an AI assistant. It gives general information about food and nutrition, estimates calories from
          photos and suggests meal ideas. It can be wrong, and it is <Term>not</Term> medical, dietetic or other
          professional advice.
        </p>
        <Bullets>
          <li>Do not use Nutri to diagnose, treat or manage a medical condition.</li>
          <li>
            If you have a condition such as diabetes, high blood pressure, kidney disease, an eating disorder or a
            pregnancy, Nutri will point you to a dietitian. Please follow that advice.
          </li>
          <li>Check Nutri&apos;s calorie and nutrient figures before relying on them.</li>
          <li>Nutri has a daily limit on questions so it stays available to everyone.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "payments",
    title: "Payments",
    body: (
      <>
        <p>
          Payments are processed by Monnify (Moniepoint). We don&apos;t store your card details. You pay NutriChef,
          and we pay the partner after taking our fees.
        </p>
        <p>
          Refunds follow our{" "}
          <Link href="/legal/refunds" className={linkCls}>
            refund policy
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    id: "conduct",
    title: "Using NutriChef fairly",
    body: (
      <>
        <p>Everyone on NutriChef agrees not to:</p>
        <Bullets>
          <li>harass, threaten or abuse riders, chefs, dietitians, customers or our staff;</li>
          <li>give false information, impersonate anyone, or use someone else&apos;s payment method;</li>
          <li>
            arrange to complete orders or consultations outside the app to avoid fees (for this reason phone numbers
            and email addresses are hidden in consultation chats);
          </li>
          <li>post fake reviews, or reviews in return for payment or free food;</li>
          <li>misuse refunds or delivery codes, or try to break, overload or reverse-engineer the app.</li>
        </Bullets>
      </>
    ),
  },
  {
    id: "partners",
    title: "Extra terms for partners",
    body: (
      <>
        <p>If you sell, deliver or consult on NutriChef, you also agree that:</p>
        <Bullets>
          <li>
            The details and documents you give us are true and current, and you will renew them before they expire.
            We may hide your listing while a document is missing or expired.
          </li>
          <li>
            <Term>Chefs and vendors</Term> prepare food in clean conditions, follow Lagos State food hygiene rules, hold
            a valid food handler certificate <Decide>[confirm the certificates required]</Decide>, describe dishes and
            main ingredients honestly, and keep menus and stock up to date.
          </li>
          <li>
            <Term>Riders</Term> hold a valid licence and papers for their vehicle, obey traffic laws, keep food sealed
            and handle it safely, and only mark an order delivered with the customer&apos;s code.
          </li>
          <li>
            <Term>Dietitians</Term> hold a current licence from the Dietitians Registration Board of Nigeria{" "}
            <Decide>[confirm regulator]</Decide>, act within their professional scope, keep patient information
            confidential and refer patients to a doctor where needed.
          </li>
          <li>
            We deduct a commission from each completed sale, delivery or consultation. Current rates are shown in your
            app and we will give you at least <Decide>[14]</Decide> days&apos; notice before raising them.
          </li>
          <li>
            Earnings become available to withdraw once the order or session is complete, and are paid to the bank
            account you gave us. We may hold a payout while we look into a complaint or suspected fraud.
          </li>
          <li>
            You are responsible for your own taxes and any business registration your work needs.
          </li>
          <li>
            You are an independent contractor. You choose when you are online, and nothing in these terms makes you our
            employee, agent or partner in law.
          </li>
        </Bullets>
      </>
    ),
  },
  {
    id: "reviews",
    title: "Reviews and content",
    body: (
      <p>
        You keep ownership of the photos, menus, reviews and messages you post, and you allow us to show them in the
        app and use them to promote NutriChef. Content must be honest and lawful. We may remove content that breaks
        these terms.
      </p>
    ),
  },
  {
    id: "suspension",
    title: "Suspension and closing accounts",
    body: (
      <p>
        We may suspend or close an account that breaks these terms, puts people at risk, or is involved in fraud. Where
        it is safe to do so we will tell you why and give you a chance to respond. A suspended customer can&apos;t place
        new orders or bookings; a suspended partner can&apos;t take new work. Money already owed to you is not lost
        because of a suspension, unless it came from fraud.
      </p>
    ),
  },
  {
    id: "liability",
    title: "Our responsibility to you",
    body: (
      <>
        <p>
          We work hard to keep NutriChef running and the people on it trustworthy, but the app is provided &quot;as
          is&quot; and may sometimes be unavailable.
        </p>
        <p>
          As far as the law allows, we are not liable for losses that were not foreseeable, for loss of profit or
          business, or for the acts of partners beyond our reasonable control. Otherwise, our total liability to you
          for any claim is limited to the amount you paid for the order or booking concerned{" "}
          <Decide>[lawyer to confirm cap]</Decide>. None of this limits liability for death or personal injury caused by
          our negligence, for fraud, or anything else the law does not allow us to limit.
        </p>
      </>
    ),
  },
  {
    id: "changes",
    title: "Changes to the app and these terms",
    body: (
      <p>
        We may update these terms as NutriChef changes. We will post the new version here with a new effective date
        and, if a change matters to you, tell you in the app or by email at least <Decide>[14]</Decide> days before it
        applies. If you keep using NutriChef after that, the new terms apply.
      </p>
    ),
  },
  {
    id: "disputes",
    title: "Complaints and disputes",
    body: (
      <>
        <p>
          If something goes wrong, contact support first at <Fill value={COMPANY.supportEmail} />. We aim to reply
          within <Decide>[48 hours]</Decide>.
        </p>
        <p>
          If we can&apos;t resolve it together, either of us may refer the dispute to mediation at the Lagos Multi-Door
          Courthouse before going to court <Decide>[lawyer to confirm]</Decide>. These terms are governed by the laws of
          the Federal Republic of Nigeria and of Lagos State, and the courts of Lagos State have jurisdiction. You may
          also contact the Federal Competition and Consumer Protection Commission.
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

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of use"
      href="/legal/terms"
      intro={
        <p>
          These are the rules for using NutriChef, whether you order food, book a dietitian, or cook, deliver or consult
          on the app. Please read them; the short version is: be honest, be respectful, and tell us when something goes
          wrong.
        </p>
      }
      sections={sections}
    />
  );
}
