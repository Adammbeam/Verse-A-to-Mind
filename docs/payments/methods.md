# Payment methods

Generated from void-live-deploy/data/payment-methods.json. Typical fees are public ballpark figures, not a quote. A method that is not listed is one new row.

| Method | Family | Regions | Rails by fee at $100 | Verse | Enabling |
| --- | --- | --- | --- | --- | --- |
| Visa | card | * | Checkout.com $2.70, Square $2.70, Adyen $3.00, Stripe $3.20, Braintree $3.48, PayPal $3.98, dLocal $4.15, Polar $4.40, Lemon Squeezy $5.50, Paddle $5.50, FastSpring $6.85, Gumroad $10.50 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| Mastercard | card | * | Checkout.com $2.70, Square $2.70, Adyen $3.00, Stripe $3.20, Braintree $3.48, PayPal $3.98, dLocal $4.15, Polar $4.40, Lemon Squeezy $5.50, Paddle $5.50, FastSpring $6.85, Gumroad $10.50 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| American Express | card | * | Checkout.com $2.70, Adyen $3.00, Stripe $3.20, Braintree $3.48, PayPal $3.98, Lemon Squeezy $5.50, Paddle $5.50, Gumroad $10.50 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| Apple Pay | wallet | * | Checkout.com $2.70, Adyen $3.00, Stripe $3.20, Gumroad $10.50 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| Google Pay | wallet | * | Checkout.com $2.70, Adyen $3.00, Stripe $3.20, Gumroad $10.50 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| PayPal | wallet | * | Braintree $3.48, PayPal $3.98 | stub | Stub. Needs an account at that provider and one adapter file. Returns not enabled. |
| Venmo | wallet | US | Braintree $3.48, PayPal $3.98 | stub | Stub. Needs an account at that provider and one adapter file. Returns not enabled. |
| ACH | bank | US | Manual $0.00, Stripe $1.10, Adyen $3.00 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| UPI | bank | IN | Razorpay $2.00, Stripe $3.20 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| Klarna | bnpl | * | Adyen $3.00, Stripe $5.80 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| x402 agent pay | crypto | * | Direct on-chain $0.00, x402 $0.00 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| USDC | crypto | * | Direct on-chain $0.00, x402 $0.00, Coinbase Commerce $1.00 | adapter | Built adapter. The new path stays off until COMMERCE_RAILS=on. Live checkout is unchanged. If this rail is unhealthy, the router uses the next healthy rail. |
| Bitcoin | crypto | * | BTCPay $0.00, Coinbase Commerce $1.00 | stub | Stub. Needs an account at that provider and one adapter file. Returns not enabled. |
| Zelle | manual | US | Manual $0.00 | manual | Manual. The order stays awaiting payment until the owner marks it paid. The new path stays off until COMMERCE_RAILS=on. |
| Cash App cashtag | manual | US | Manual $0.00 | manual | Manual. The order stays awaiting payment until the owner marks it paid. The new path stays off until COMMERCE_RAILS=on. |
