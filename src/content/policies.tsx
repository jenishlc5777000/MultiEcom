/**
 * Policy templates. Numbers (shipping fee, free-shipping threshold, return
 * window, payment hold) come from store settings so they always match checkout.
 * Every <Fill> is a business detail the owner must supply, and the whole text
 * should be reviewed (ideally by a professional) before launch.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { Fill } from "@/components/content/placeholder";
import type { PolicySlug } from "@/config/site";
import { formatINR } from "@/lib/utils";

export type StoreFacts = {
  shippingFlatFee: number;
  freeShippingThreshold: number;
  returnWindowDays: number;
  unpaidOrderTtlMinutes: number;
  contactEmail: string;
  /** Admin → Settings → Contact phone. */
  contactPhone?: string;
};

export type Policy = {
  title: string;
  lead: string;
  sections: { id: string; heading: string; body: ReactNode }[];
};

const phone = (s: StoreFacts) => (s.contactPhone ? <a href={`tel:${s.contactPhone.replace(/[^\d+]/g, "")}`}>{s.contactPhone}</a> : <Fill>contact phone</Fill>);
const contact = (s: StoreFacts) => (s.contactEmail ? <a href={`mailto:${s.contactEmail}`}>{s.contactEmail}</a> : <Fill>contact email</Fill>);

export function getPolicy(slug: PolicySlug, s: StoreFacts): Policy {
  switch (slug) {
    case "shipping":
      return {
        title: "Shipping Policy",
        lead: "How and when your Nibbea creations reach you.",
        sections: [
          {
            id: "charges",
            heading: "1. Shipping charges",
            body: (
              <>
                <p>We take care to prepare, pack, and deliver every order with care, whether you choose a ceramic creation or an arts &amp; crafts kit.</p>
                <ul>
                {s.shippingFlatFee === 0 ? (
                  <li>Shipping is free on every order.</li>
                ) : (
                  <li>
                    Standard shipping is <strong>{formatINR(s.shippingFlatFee)} per order</strong>
                    {s.freeShippingThreshold > 0 && (
                      <>. Shipping is free on orders of <strong>{formatINR(s.freeShippingThreshold)} or more</strong></>
                    )}
                  </li>
                )}
                  <li>The applicable shipping charge is shown at checkout before payment.</li>
                  <li>Available shipping offers will be shown on our website.</li>
                </ul>
              </>
            ),
          },
          {
            id: "dispatch",
            heading: "2. Order processing & dispatch",
            body: (
              <>
                <p>Dispatch times depend on the products in your order.</p>
                <p><strong>Ready-to-ship products:</strong> Ready-to-ship ceramics and arts &amp; crafts kits are prepared for dispatch after successful payment confirmation. Expected dispatch time: <strong>2 days</strong>.</p>
                <p><strong>Made-to-order ceramics:</strong> Some creations are made after an order is placed. Production takes an estimated <strong>7–10 days</strong> and includes shaping, drying, finishing, firing, and quality checks. Once ready, the piece is securely packed and dispatched.</p>
                <p>Production time is separate from courier delivery time. Handmade pieces may occasionally need additional time; we&apos;ll contact you if there is a significant delay.</p>
              </>
            ),
          },
          {
            id: "delivery",
            heading: "3. Delivery & order tracking",
            body: (
              <>
                <p>We ship to serviceable locations across India. Estimated delivery is <strong>5–7 days after dispatch</strong>. Timing can vary by destination PIN code, courier service, weather, and other logistics.</p>
                <p>After dispatch, tracking details will be shared through your Nibbea account or the contact details on your order, depending on the available tracking service.</p>
                <p>Please enter an accurate shipping address, PIN code, and contact number when ordering.</p>
              </>
            ),
          },
          {
            id: "packaging",
            heading: "4. Safe & secure packaging",
            body: (
              <>
                <p>Every product is packed to help it reach you in excellent condition. Ceramics are protected with materials suited to fragile items. Craft kits, figurines, paints, and brushes are securely arranged to protect their contents.</p>
                <h3>If your order arrives damaged</h3>
                <p>If you receive a broken, damaged, or incorrect product, contact our support team promptly with your order number, clear photos of the product and outer packaging, and an unboxing video if available. We&apos;ll review the issue under our <Link href="/policies/returns">Returns &amp; Refunds Policy</Link>.</p>
              </>
            ),
          },
          {
            id: "international",
            heading: "5. International shipping",
            body: <p>Our online shipping policy currently covers deliveries within India. For orders outside India, please contact us before ordering. International delivery is subject to confirmation.</p>,
          },
          {
            id: "contact",
            heading: "Need assistance?",
            body: <p>Have a question about shipping, delivery, or your order? We&apos;re happy to help. <Link href="/contact">Visit our Contact Us page</Link> for assistance.</p>,
          },
        ],
      };

    case "returns":
      return {
        title: "Returns & Refunds",
        lead: "At Nibbea, every product is thoughtfully created, carefully inspected, and securely packed. Your satisfaction matters to us, and we’re here to help if something isn’t right with your order.",
        sections: [
          {
            id: "eligibility",
            heading: "What Can Be Returned",
            body: (
              <ul>
                <li>Your product arrives damaged or defective.</li>
                <li>You receive an incorrect product.</li>
                <li>Your product is significantly different from its description.</li>
              </ul>
            ),
          },
          {
            id: "conditions",
            heading: "Return Conditions",
            body: (
              <>
                <ul>
                  <li>Items should be unused and in their original condition, wherever possible.</li>
                  <li>All supplied components and accessories should be included.</li>
                </ul>
                <p>These conditions do not affect your applicable statutory consumer rights.</p>
              </>
            ),
          },
          {
            id: "handmade",
            heading: "A Note on Our Creations",
            body: <p>Some of our products are handcrafted or individually produced, making each piece unique. Minor variations in colour, texture, shape, dimensions, and finish may naturally occur. Such variations are not considered defects unless they materially differ from the product description or agreed specifications.</p>,
          },
          {
            id: "how",
            heading: "How to Request a Return",
            body: (
              <>
                <ol>
                  <li>Contact us through our <Link href="/contact">Contact Us page</Link> within <strong>{s.returnWindowDays} day{s.returnWindowDays === 1 ? "" : "s"} of delivery</strong>.</li>
                  <li>Share your order number, product details, and reason for the request.</li>
                  <li>For damaged, defective, or incorrect products, include clear photographs of the item and packaging. An unboxing video is helpful if available, but not mandatory.</li>
                  <li>Our team aims to respond within 2 working days with further instructions.</li>
                </ol>
                <p>Please do not send products back without receiving return instructions.</p>
              </>
            ),
          },
          {
            id: "refunds",
            heading: "Refunds",
            body: (
              <>
                <p>Once your request is reviewed and approved, we will arrange an appropriate resolution, which may include a replacement, return, or refund.</p>
                <ul>
                  <li>Approved refunds will be issued to the original payment method through our payment provider, where supported.</li>
                  <li>Refunds are generally initiated within 5–7 working days after approval or completion of any required return inspection.</li>
                  <li>Your bank or payment provider may require additional time to reflect the amount.</li>
                </ul>
                <p>If a replacement is unavailable, we will offer an appropriate refund.</p>
              </>
            ),
          },
          {
            id: "shipping",
            heading: "Return Shipping",
            body: <p>For verified damaged, defective, or incorrect products, Nibbea will arrange return shipping or cover reasonable approved return shipping costs. Customers should contact us before arranging any return shipment.</p>,
          },
          { id: "contact", heading: "Questions?", body: <p>We’re always happy to help. For return requests, refund updates, or order-related questions, please reach out through our <Link href="/contact">Contact Us page</Link>.</p> },
          { id: "signoff", heading: "", body: <p><strong>Nibbea — Crafted with Care. Delivered with Love.</strong></p> },
        ],
      };

    case "privacy":
      return {
        title: "Privacy Policy",
        lead: "At Nibbea, we respect your privacy and are committed to protecting your personal information.",
        sections: [
          {
            id: "collect",
            heading: "What We Collect",
            body: (
              <>
                <p>We collect your name, email address, phone number, shipping address and order details. If you sign in with Google, we may also receive your profile information.</p>
                <p>Payments are securely processed through Razorpay. We do not directly store your card, UPI or banking credentials.</p>
              </>
            ),
          },
          {
            id: "use",
            heading: "How We Use Your Information",
            body: (
              <ul>
                <li>To process, deliver and support your orders.</li>
                <li>To manage your account and send essential notifications.</li>
                <li>To handle customer enquiries, returns and refunds.</li>
                <li>To maintain website security and comply with legal requirements.</li>
                <li>To send promotional updates with your consent, with an option to unsubscribe.</li>
              </ul>
            ),
          },
          {
            id: "share",
            heading: "Who We Share It With",
            body: (
              <>
                <p>We share necessary information with trusted service providers:</p>
                <ul>
                  <li><strong>Razorpay:</strong> Payment processing.</li>
                  <li><strong>Google:</strong> Account authentication.</li>
                  <li><strong>Shipping Partners:</strong> Order delivery and tracking.</li>
                </ul>
                <p>We do not sell or rent your personal information.</p>
              </>
            ),
          },
          {
            id: "cookies",
            heading: "Cookies",
            body: <p>We use essential cookies to manage your login session, remember your shopping cart and support website functionality.</p>,
          },
          {
            id: "rights",
            heading: "Data Protection & Your Rights",
            body: (
              <>
                <p>We take reasonable measures to protect your personal information and retain it only as necessary for business and legal requirements.</p>
                <p>You may request access, correction or deletion of your personal information, withdraw consent or raise privacy concerns, subject to applicable law.</p>
              </>
            ),
          },
          {
            id: "changes",
            heading: "Changes to This Policy",
            body: <p>We may update this Privacy Policy periodically. Any changes will be published on this page.</p>,
          },
          {
            id: "contact",
            heading: "Contact Us",
            body: (
              <>
                <p>For privacy-related questions or requests, please contact:</p>
                <p>
                  <strong>Nibbea – JTS Enterprises</strong>
                  <br />
                  Email: {contact(s)}
                  <br />
                  Phone: {phone(s)}
                  <br />
                  Website: <a href="https://www.nibbea.com">www.nibbea.com</a>
                </p>
              </>
            ),
          },
        ],
      };

    case "terms":
      return {
        title: "Terms of Sale",
        lead: "By placing an order on Nibbea, you agree to the following terms and conditions.",
        sections: [
          {
            id: "seller",
            heading: "Who You're Buying From",
            body: <p>Nibbea is operated by JTS Enterprises, India. All purchases made through www.nibbea.com are subject to these terms.</p>,
          },
          {
            id: "prices",
            heading: "Prices and Payment",
            body: (
              <ul>
                <li>All prices are displayed in Indian Rupees (INR).</li>
                <li>Applicable taxes and shipping charges will be displayed before payment.</li>
                <li>Payments are securely processed through Razorpay using UPI, cards and net banking.</li>
                <li>Orders are confirmed upon successful payment.</li>
                <li>Items in an unpaid checkout are reserved for {s.unpaidOrderTtlMinutes} minutes and then released.</li>
              </ul>
            ),
          },
          {
            id: "product",
            heading: "Product Information",
            body: (
              <>
                <p>We strive to display accurate product descriptions, images, dimensions and colours.</p>
                <p>Minor variations in colour, texture, size and finish may occur due to the nature of our production processes. Such variations are not considered defects unless they materially differ from the product description.</p>
              </>
            ),
          },
          {
            id: "availability",
            heading: "Product Availability",
            body: (
              <>
                <p>All orders are subject to product availability. Ready-to-ship and made-to-order products may have different processing times.</p>
                <p>If we are unable to fulfil an order, we will notify you and arrange an appropriate refund.</p>
              </>
            ),
          },
          {
            id: "cancellations",
            heading: "Cancellations",
            body: (
              <ul>
                <li>Ready-to-ship orders may be cancelled before dispatch.</li>
                <li>Made-to-order and customised products may be cancelled before production begins.</li>
                <li>Once dispatched or production has commenced, cancellations are generally not accepted, subject to applicable consumer rights.</li>
              </ul>
            ),
          },
          {
            id: "shipping-returns",
            heading: "Shipping and Returns",
            body: (
              <>
                <p>All orders are subject to our Shipping Policy and Returns &amp; Refunds Policy.</p>
                <ul>
                  <li><Link href="/policies/shipping">Shipping Policy</Link></li>
                  <li><Link href="/policies/returns">Returns &amp; Refunds Policy</Link></li>
                </ul>
              </>
            ),
          },
          {
            id: "ip",
            heading: "Intellectual Property",
            body: <p>Nibbea&apos;s original designs, branding, logos, photographs and website content are protected by applicable intellectual property laws. Unauthorised reproduction or commercial use is prohibited.</p>,
          },
          {
            id: "law",
            heading: "Governing Law",
            body: <p>These terms are governed by the applicable laws of India. Any disputes shall be subject to the jurisdiction of the competent courts, without limiting statutory consumer rights.</p>,
          },
          {
            id: "contact",
            heading: "Contact Us",
            body: (
              <>
                <p>For questions regarding these terms or your purchase, please contact:</p>
                <p>
                  <strong>Nibbea – JTS Enterprises</strong>
                  <br />
                  Email: {contact(s)}
                  <br />
                  Phone: {phone(s)}
                  <br />
                  Website: <a href="https://www.nibbea.com">www.nibbea.com</a>
                </p>
              </>
            ),
          },
        ],
      };
  }
}
