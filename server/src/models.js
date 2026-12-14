import mongoose from 'mongoose';

const { Schema, model } = mongoose;

export const CATEGORIES = ['music', 'theatre', 'festival', 'nightlife', 'culture', 'art', 'food', 'sport', 'tech', 'wellness', 'market'];
export const LANGS = ['en', 'lv', 'ru'];

const localized = { en: { type: String, default: '' }, lv: { type: String, default: '' }, ru: { type: String, default: '' } };

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'organizer', 'admin'], default: 'user' },
    interests: [{ type: String, enum: CATEGORIES }],
    saved: [{ type: Schema.Types.ObjectId, ref: 'Event' }],
    attended: [{ type: Schema.Types.ObjectId, ref: 'Event' }],
    organizer: {
      name: { type: String, trim: true, maxlength: 100 },
      website: { type: String, maxlength: 300 },
      about: { type: String, maxlength: 1000 },
      verified: { type: Boolean, default: false },
      verificationRequested: { type: Boolean, default: false },
    },
  },
  { timestamps: true },
);

const eventSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: localized,
    category: { type: String, required: true, enum: CATEGORIES, index: true },
    tags: [{ type: String, trim: true, lowercase: true, maxlength: 30 }],
    venue: { type: String, required: true, trim: true, maxlength: 200 },
    address: { type: String, default: '', maxlength: 200 },
    neighbourhood: { type: String, default: '', trim: true, maxlength: 60, index: true },
    location: { type: { lat: Number, lng: Number, _id: false }, default: null },
    // Every date the event runs. startsAt/endsAt span the first to the last of them.
    occurrences: [{ _id: false, startsAt: Date, endsAt: Date, hasTime: { type: Boolean, default: true } }],
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    price: { type: Number, min: 0, default: null }, // null: not published
    priceMax: { type: Number, min: 0, default: null },
    ticketUrl: { type: String, default: '', maxlength: 500 },
    // Set for imported events, which have no organizer account here.
    source: { name: String, url: String, externalId: String, seenAt: Date },
    capacity: { type: Number, min: 0, default: null },
    sold: { type: Number, default: 0 },
    imageUrl: { type: String, default: '', maxlength: 500 },
    website: { type: String, default: '', maxlength: 300 },
    organizer: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    featured: { type: Boolean, default: false },
    featureRequested: { type: Boolean, default: false },
  },
  { timestamps: true },
);

eventSchema.index({ 'source.externalId': 1 }, { unique: true, sparse: true });

eventSchema.pre('validate', function () {
  if (this.source?.externalId && this.occurrences.length) {
    this.startsAt = this.occurrences[0].startsAt;
    this.endsAt = new Date(Math.max(...this.occurrences.map((o) => o.endsAt)));
  } else {
    this.occurrences = [{ startsAt: this.startsAt, endsAt: this.endsAt, hasTime: true }];
  }
});

const bookingSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    quantity: { type: Number, required: true, min: 1, max: 10 },
    unitPrice: { type: Number, required: true },
    commission: { type: Number, required: true },
    code: { type: String, required: true, unique: true },
  },
  { timestamps: true },
);

// Cached map lookups, and when each source was last imported.
const placeSchema = new Schema({ _id: String, location: { lat: Number, lng: Number }, neighbourhood: String });
const syncSchema = new Schema({ _id: String, at: Date, saved: Number, failed: Number });

export const Place = model('Place', placeSchema);
export const Sync = model('Sync', syncSchema);
export const User = model('User', userSchema);
export const Event = model('Event', eventSchema);
export const Booking = model('Booking', bookingSchema);
