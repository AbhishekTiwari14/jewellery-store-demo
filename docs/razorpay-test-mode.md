# Razorpay Test Mode manual verification

This integration intentionally supports only Razorpay Test Mode. `DemoPaymentProvider` remains the default and is selected with `PAYMENT_MODE=demo`.

1. In the Razorpay Dashboard, switch to **Test Mode**, create API keys, and create a webhook secret.
2. Set `PAYMENT_MODE=razorpay_test`, `DEMO_MODE=true`, `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET=...`, and `RAZORPAY_WEBHOOK_SECRET=...` in the API environment. Never commit these values.
3. Configure the Test Mode webhook URL as `https://<public-api-host>/api/v1/webhooks/razorpay`. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, and `order.paid`. Local testing requires a publicly reachable HTTPS URL.
4. Start API and storefront, add an in-stock variant to the cart, and open checkout. Confirm the notice says that no real payment is charged.
5. Submit fictional contact/address details. In the Razorpay window verify it says Test Mode, then use a Razorpay test payment method from the Dashboard documentation.
6. Confirm the order becomes paid/confirmed, inventory `reserved` returns to its prior value, `onHand` decreases once, the cart is converted, and one `razorpaywebhookevents` record exists per `x-razorpay-event-id`.
7. Replay the same webhook from the Razorpay Dashboard. Confirm no second inventory movement or order transition occurs.
8. Exercise a failed test payment. Confirm the order is failed/cancelled and its reservation is released without reducing `onHand`.

Safety checks: a `rzp_live_` key or unsupported `PAYMENT_MODE` fails environment validation; live payments are not implemented or selectable. Checkout amounts, currency, order IDs, and settlement values are always taken from the stored server order.
