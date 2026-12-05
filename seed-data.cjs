// =====================================================================
// WAFRA OFFLINE — Pre-seeded Demo Database (seed-data.cjs)
// Creates realistic Egyptian partners, surplus meals, charities, orders,
// pending & paid demo payments, donations, deliveries, and subscriptions.
// =====================================================================

function createInitialDb() {
  const now = Date.now();
  const daysAgo = (d) => new Date(now - d * 86400000).toISOString();
  const daysFromNow = (d) => new Date(now + d * 86400000).toISOString();

  const U_ADMIN    = "11111111-1111-4111-8111-111111111101";
  const U_PRO      = "11111111-1111-4111-8111-111111111102";
  const U_PARTNER  = "11111111-1111-4111-8111-111111111103";
  const U_PARTNER3 = "11111111-1111-4111-8111-111111111104";
  const U_PENDING  = "11111111-1111-4111-8111-111111111105";
  const U_CHARITY  = "11111111-1111-4111-8111-111111111106";
  const U_CUSTOMER = "11111111-1111-4111-8111-111111111107";

  return {
    meta: {
      nextIds: {
        partners: 10,
        partner_documents: 10,
        charities: 10,
        menu_items: 25,
        orders: 105,
        order_items: 205,
        payments: 305,
        donations: 405,
        donation_items: 505,
        deliveries: 605,
        recommended_charities: 10,
        contact_inquiries: 10,
        subscription_payments: 705,
        pro_applications: 805
      }
    },

    // Password for all demo accounts: Wafra123!
    auth_credentials: {
      "admin@wafra.local":    { id: U_ADMIN,    password: "Wafra123!" },
      "pro@wafra.local":      { id: U_PRO,      password: "Wafra123!" },
      "partner@wafra.local":  { id: U_PARTNER,  password: "Wafra123!" },
      "bakery@wafra.local":   { id: U_PARTNER3, password: "Wafra123!" },
      "pending@wafra.local":  { id: U_PENDING,  password: "Wafra123!" },
      "charity@wafra.local":  { id: U_CHARITY,  password: "Wafra123!" },
      "customer@wafra.local": { id: U_CUSTOMER, password: "Wafra123!" }
    },

    users: [
      { id: U_ADMIN,    email: "admin@wafra.local",    name: "Yehia Admin",          phone: "01000000001", role: "admin",    is_active: true, created_at: daysAgo(60) },
      { id: U_PRO,      email: "pro@wafra.local",      name: "Nile Kitchen Owner",   phone: "01000000002", role: "partner",  is_active: true, created_at: daysAgo(45) },
      { id: U_PARTNER,  email: "partner@wafra.local",  name: "Cairo Bakehouse",      phone: "01000000003", role: "partner",  is_active: true, created_at: daysAgo(30) },
      { id: U_PARTNER3, email: "bakery@wafra.local",   name: "Canal Roast Cafe",     phone: "01000000004", role: "partner",  is_active: true, created_at: daysAgo(25) },
      { id: U_PENDING,  email: "pending@wafra.local",  name: "Delta Sweets Applicant", phone: "01000000005", role: "partner", is_active: true, created_at: daysAgo(2) },
      { id: U_CHARITY,  email: "charity@wafra.local",  name: "Egyptian Food Bank",   phone: "01000000006", role: "charity",  is_active: true, created_at: daysAgo(50) },
      { id: U_CUSTOMER, email: "customer@wafra.local", name: "Sara Ahmed",           phone: "01012345678", role: "customer", is_active: true, created_at: daysAgo(20) }
    ],

    partners: [
      {
        id: 1, user_id: U_PRO, business_name: "Nile Fresh Kitchen", business_type: "Restaurant",
        business_category: "Restaurant", address: "14 El-Tahrir St, Nasr City", city: "Cairo",
        license_number: "CR-2026-1001", contact_name: "Omar Hassan", contact_phone: "01000000002",
        logo_url: "assets/images/business1.webp", is_verified: true,
        reviewed_at: daysAgo(44), review_note: null, created_at: daysAgo(45)
      },
      {
        id: 2, user_id: U_PARTNER, business_name: "Cairo Artisan Bakehouse", business_type: "Bakery",
        business_category: "Bakery", address: "28 El-Gomhouria St, Maadi", city: "Cairo",
        license_number: "CR-2026-1002", contact_name: "Mona Adel", contact_phone: "01000000003",
        logo_url: "assets/images/business2.webp", is_verified: true,
        reviewed_at: daysAgo(29), review_note: null, created_at: daysAgo(30)
      },
      {
        id: 3, user_id: U_PARTNER3, business_name: "Canal Roast & Cafe", business_type: "Cafe",
        business_category: "Cafe", address: "9 Sultan Hussein St", city: "Ismailia",
        license_number: "CR-2026-1003", contact_name: "Karim Nabil", contact_phone: "01000000004",
        logo_url: "assets/images/business3.webp", is_verified: true,
        reviewed_at: daysAgo(24), review_note: null, created_at: daysAgo(25)
      },
      {
        id: 4, user_id: U_PENDING, business_name: "Delta Homemade Sweets", business_type: "Bakery",
        business_category: "Bakery", address: "4 El-Thawra St", city: "Ismailia",
        license_number: "CR-2026-1099", contact_name: "Heba Tarek", contact_phone: "01000000005",
        logo_url: "assets/images/about2.webp", is_verified: false,
        reviewed_at: null, review_note: null, created_at: daysAgo(2)
      }
    ],

    partner_documents: [
      { id: 1, partner_id: 4, doc_kind: "commercial_register", storage_path: "4/commercial_register.txt", file_name: "commercial_register.pdf", mime_type: "application/pdf", file_size: 42000, uploaded_at: daysAgo(2) }
    ],

    charities: [
      { id: 1, user_id: U_CHARITY, name: "Egyptian Food Bank",    registration_number: "NGO-101", address: "New Cairo",    city: "Cairo",      description: "Leading food bank fighting hunger across Egypt.",           is_verified: true, created_at: daysAgo(50) },
      { id: 2, user_id: null,      name: "Misr El Kheir",         registration_number: "NGO-102", address: "Mokattam",     city: "Cairo",      description: "Community nutrition and family meal support programs.",     is_verified: true, created_at: daysAgo(48) },
      { id: 3, user_id: null,      name: "Resala Charity",        registration_number: "NGO-103", address: "El-Sheikh Zayed", city: "Giza",    description: "Volunteer-driven food distribution and community outreach.", is_verified: true, created_at: daysAgo(46) },
      { id: 4, user_id: null,      name: "Al Orman Association",  registration_number: "NGO-104", address: "El-Thawra St", city: "Ismailia",   description: "Supporting vulnerable families in the Canal governorates.",  is_verified: true, created_at: daysAgo(40) },
      { id: 5, user_id: null,      name: "Egyptian Red Crescent", registration_number: "NGO-105", address: "Smouha",       city: "Alexandria", description: "Humanitarian relief and daily meal distribution.",           is_verified: true, created_at: daysAgo(35) }
    ],

    menu_items: [
      { id: 1, partner_id: 1, name: "Grilled Chicken & Herb Rice Box",  description: "Char-grilled marinated chicken breast served over aromatic herb rice with roasted seasonal vegetables and garlic dip.", price: 95,  stock_quantity: 14, is_available: true, image_url: "assets/images/about1.webp", created_at: daysAgo(10) },
      { id: 2, partner_id: 1, name: "Mediterranean Quinoa Salad Bowl",  description: "Fresh cucumbers, cherry tomatoes, feta cheese, Kalamata olives, and lemon-oregano olive oil dressing.",                  price: 75,  stock_quantity: 12, is_available: true, image_url: "assets/images/about2.webp", created_at: daysAgo(9) },
      { id: 3, partner_id: 1, name: "Family Surplus Mezze & Grills",    description: "Generous end-of-day chef box with grilled kofta, shish tawook, hummus, tahini, and warm pita bread for two.",          price: 160, stock_quantity: 8,  is_available: true, image_url: "assets/images/about3.webp", created_at: daysAgo(8) },
      { id: 4, partner_id: 1, name: "Slow-Cooked Beef Fattah Bowl",     description: "Traditional Egyptian toasted bread, fragrant white rice, tomato-garlic sauce, and tender slow-cooked beef.",           price: 120, stock_quantity: 10, is_available: true, image_url: "assets/images/business1.webp", created_at: daysAgo(7) },
      { id: 5, partner_id: 2, name: "Artisan Bakery Surprise Box",      description: "Curated box of 5 freshly baked butter croissants, pain au chocolat, and cheese danishes saved from today's batch.",     price: 85,  stock_quantity: 16, is_available: true, image_url: "assets/images/about4.webp", created_at: daysAgo(6) },
      { id: 6, partner_id: 2, name: "Sourdough & Zaatar Flatbread Pack",description: "One crusty country sourdough loaf plus two warm zaatar and olive oil manakish baked this morning.",                    price: 70,  stock_quantity: 9,  is_available: true, image_url: "assets/images/business2.webp", created_at: daysAgo(5) },
      { id: 7, partner_id: 2, name: "Cinnamon Roll & Pastry Duo",       description: "Two glazed brioche cinnamon rolls paired with a seasonal fruit tart slice.",                                           price: 65,  stock_quantity: 11, is_available: true, image_url: "assets/images/about5.webp", created_at: daysAgo(4) },
      { id: 8, partner_id: 3, name: "Iced Latte & Turkey Croissant",    description: "Specialty cold-brew latte paired with a freshly pressed smoked turkey and cheddar croissant sandwich.",                price: 90,  stock_quantity: 15, is_available: true, image_url: "assets/images/business3.webp", created_at: daysAgo(3) },
      { id: 9, partner_id: 3, name: "Canal Evening Pastry & Tea Box",   description: "Assorted savory mini pies, almond cookies, and two herbal tea bags — ideal for evening sharing.",                     price: 60,  stock_quantity: 18, is_available: true, image_url: "assets/images/donate.webp", created_at: daysAgo(2) },
      { id: 10, partner_id: 3, name: "Roasted Veggie Panini Meal",      description: "Warm ciabatta panini filled with roasted zucchini, peppers, mozzarella, and basil pesto.",                            price: 80,  stock_quantity: 7,  is_available: true, image_url: "assets/images/donate2.webp", created_at: daysAgo(1) }
    ],

    orders: [
      { id: 101, customer_id: U_CUSTOMER, partner_id: 1, order_type: "self_meal", status: "completed", total_amount: 190, created_at: daysAgo(4) },
      { id: 102, customer_id: U_CUSTOMER, partner_id: 2, order_type: "self_meal", status: "confirmed", total_amount: 85,  created_at: daysAgo(1) },
      { id: 103, customer_id: U_CUSTOMER, partner_id: 1, order_type: "self_meal", status: "pending",   total_amount: 120, created_at: daysAgo(0.1) }
    ],

    order_items: [
      { id: 201, order_id: 101, menu_item_id: 1, quantity: 2, unit_price: 95 },
      { id: 202, order_id: 102, menu_item_id: 5, quantity: 1, unit_price: 85 },
      { id: 203, order_id: 103, menu_item_id: 4, quantity: 1, unit_price: 120 }
    ],

    payments: [
      { id: 301, order_id: 101, amount: 190, status: "paid",    method: "card", transaction_ref: "DEMO-101", idempotency_key: "seed-pay-101", paid_at: daysAgo(4) },
      { id: 302, order_id: 102, amount: 85,  status: "paid",    method: "cash", transaction_ref: "COD-102",  idempotency_key: "seed-pay-102", paid_at: daysAgo(1) },
      { id: 303, order_id: 103, amount: 120, status: "pending", method: "card", transaction_ref: "DEMO-103", idempotency_key: "seed-pay-103", paid_at: null }
    ],

    donations: [
      { id: 401, donor_user_id: U_PRO,      donor_type: "partner",  partner_id: 1, charity_id: 1,    order_id: null, forwarded_from_id: null, status: "delivered", notes: "End-of-day surplus boxes", created_at: daysAgo(12) },
      { id: 402, donor_user_id: U_PARTNER,  donor_type: "partner",  partner_id: 2, charity_id: 1,    order_id: null, forwarded_from_id: null, status: "pending",   notes: "Fresh evening bakery trays", created_at: daysAgo(0.4) },
      { id: 403, donor_user_id: U_PARTNER3, donor_type: "partner",  partner_id: 3, charity_id: null, order_id: null, forwarded_from_id: null, status: "pending",   notes: "Open surplus pastries for pickup", created_at: daysAgo(0.2) }
    ],

    donation_items: [
      { id: 501, donation_id: 401, menu_item_id: 1, item_name: "Grilled Chicken & Herb Rice Box", quantity: 220 },
      { id: 502, donation_id: 402, menu_item_id: 5, item_name: "Artisan Bakery Surprise Box",     quantity: 18 },
      { id: 503, donation_id: 403, menu_item_id: 9, item_name: "Canal Evening Pastry & Tea Box",  quantity: 12 }
    ],

    deliveries: [
      { id: 601, donation_id: 401, charity_id: 1, beneficiaries_count: 220, proof_image_url: "assets/images/food-donation-home.webp", delivered_at: daysAgo(11), notes: "Distributed in Nasr City" }
    ],

    recommended_charities: [
      { id: 1, location_key: "cairo",    location_label: "Cairo",    charity_id: 1, updated_by: U_ADMIN, updated_at: daysAgo(10) },
      { id: 2, location_key: "ismailia", location_label: "Ismailia", charity_id: 4, updated_by: U_ADMIN, updated_at: daysAgo(10) }
    ],

    contact_inquiries: [
      { id: 1, name: "Tariq Mansour", email: "tariq@example.org", phone: "01122334455", role: "charity", subject: "Partnership in Port Said", message: "We would love to join Wafra as a verified charity partner.", status: "new", admin_note: null, created_at: daysAgo(1), updated_at: daysAgo(1) }
    ],

    subscription_plans: [
      { code: "normal_monthly", tier: "normal", period: "monthly", price_egp: 500,   is_active: true },
      { code: "normal_yearly",  tier: "normal", period: "yearly",  price_egp: 5000,  is_active: true },
      { code: "pro_monthly",    tier: "pro",    period: "monthly", price_egp: 1500,  is_active: true },
      { code: "pro_yearly",     tier: "pro",    period: "yearly",  price_egp: 15000, is_active: true }
    ],

    business_subscriptions: [
      {
        partner_id: 1, status: "active", plan_code: "pro_monthly",
        counting_from: daysAgo(45), current_period_start: daysAgo(10), current_period_end: daysFromNow(20),
        grace_ends_at: null, auto_renew: true,
        card_brand: "Visa", card_last4: "4242", card_exp_month: 12, card_exp_year: 2029,
        updated_at: daysAgo(10)
      },
      {
        partner_id: 2, status: "trial", plan_code: null,
        counting_from: daysAgo(30), current_period_start: null, current_period_end: null,
        grace_ends_at: null, auto_renew: false,
        card_brand: null, card_last4: null, card_exp_month: null, card_exp_year: null,
        updated_at: daysAgo(30)
      },
      {
        partner_id: 3, status: "grace", plan_code: null,
        counting_from: daysAgo(25), current_period_start: null, current_period_end: null,
        grace_ends_at: daysFromNow(5), auto_renew: false,
        card_brand: null, card_last4: null, card_exp_month: null, card_exp_year: null,
        updated_at: daysAgo(2)
      },
      {
        partner_id: 4, status: "trial", plan_code: null,
        counting_from: daysAgo(2), current_period_start: null, current_period_end: null,
        grace_ends_at: null, auto_renew: false,
        card_brand: null, card_last4: null, card_exp_month: null, card_exp_year: null,
        updated_at: daysAgo(2)
      }
    ],

    subscription_payments: [
      {
        id: 701, partner_id: 1, plan_code: "pro_monthly", kind: "initial", method: "card_demo",
        base_price_egp: 1500, discount_percent: 20, final_price_egp: 1200,
        status: "paid", idempotency_key: "seed-sub-701", card_brand: "Visa", card_last4: "4242",
        period_start: daysAgo(10), period_end: daysFromNow(20),
        created_at: daysAgo(10), paid_at: daysAgo(10), reviewed_by: U_ADMIN, note: "Verified Pro plan"
      }
    ],

    pro_applications: [
      {
        id: 801, partner_id: 1, status: "approved", surplus_meals_3m: 220,
        message: "We donate surplus grilled meals weekly to Egyptian Food Bank.",
        campaign_status: "running", review_note: "Approved for Pro tier!",
        reviewed_by: U_ADMIN, reviewed_at: daysAgo(11), created_at: daysAgo(12)
      }
    ]
  };
}

module.exports = { createInitialDb };
