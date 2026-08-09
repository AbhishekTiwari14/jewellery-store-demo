import type { PublicOrderExperience } from "@jewellery/contracts";

import { formatMoneyPaise } from "../../lib/money";
import { Heading } from "../ui/primitives";

type OrderExperienceViewProps = Readonly<{
  locale: "en-IN";
  order: PublicOrderExperience;
  title?: string;
}>;

function Timeline({
  events,
  title,
}: Readonly<{
  events: PublicOrderExperience["timeline"]["payment"];
  title: string;
}>) {
  return (
    <section aria-labelledby={`${title.toLowerCase()}-timeline-heading`}>
      <h2 id={`${title.toLowerCase()}-timeline-heading`}>{title}</h2>
      <ol className="order-timeline">
        {events.map((event) => (
          <li data-state={event.state} key={event.label}>
            <span aria-hidden="true" className="order-timeline__marker" />
            <div>
              <strong>{event.label}</strong>
              {event.occurredAt === undefined ? null : (
                <time dateTime={event.occurredAt}>
                  {new Intl.DateTimeFormat("en-IN", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(event.occurredAt))}
                </time>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function OrderExperienceView({
  locale,
  order,
  title = "Your order journey",
}: OrderExperienceViewProps) {
  return (
    <article className="order-experience">
      <header className="order-experience__header">
        <div>
          <p className="eyebrow">Order {order.orderNumber}</p>
          <Heading as="h1">{title}</Heading>
        </div>
        <div className="order-experience__status" role="status">
          <span>{order.paymentStatus.replaceAll("_", " ")}</span>
          <span>{order.fulfilmentStatus.replaceAll("_", " ")}</span>
        </div>
      </header>

      <div className="order-experience__grid">
        <section aria-labelledby="order-pieces-heading" className="order-pieces">
          <h2 id="order-pieces-heading">Your pieces</h2>
          <ul>
            {order.items.map((item, index) => (
              <li key={`${item.productName}-${item.variant.title}-${index}`}>
                {item.imageUrl === undefined ? (
                  <div aria-hidden="true" className="order-piece__placeholder" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element -- external seeded image hosts are white-label data.
                  <img alt="" src={item.imageUrl} />
                )}
                <div>
                  <strong>{item.productName}</strong>
                  <span>{item.variant.title} · Quantity {item.quantity}</span>
                </div>
                <span>
                  {formatMoneyPaise(item.lineTotalPaise, order.currency, locale)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="order-totals">
            <div><dt>Subtotal</dt><dd>{formatMoneyPaise(order.subtotalPaise, order.currency, locale)}</dd></div>
            <div><dt>Delivery</dt><dd>{order.shippingPaise === 0 ? "Complimentary" : formatMoneyPaise(order.shippingPaise, order.currency, locale)}</dd></div>
            <div><dt>Total</dt><dd>{formatMoneyPaise(order.totalPaise, order.currency, locale)}</dd></div>
          </dl>
        </section>

        <div className="order-experience__timelines">
          <Timeline events={order.timeline.payment} title="Payment" />
          <Timeline events={order.timeline.fulfilment} title="Fulfilment" />
        </div>
      </div>
    </article>
  );
}
