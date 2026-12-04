import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export interface IReview extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  tableNumberSnapshot: string;
  tableSessionId: mongoose.Types.ObjectId;
  orderId?: mongoose.Types.ObjectId;
  customerName?: string;
  overallRating: number;
  foodRating: number;
  serviceRating: number;
  cleanlinessRating: number;
  ambienceRating: number;
  comment?: string;
  itemRatings?: {
    menuItemId: mongoose.Types.ObjectId;
    rating: number;
  }[];
  ownerResponse?: {
    text: string;
    respondedBy: mongoose.Types.ObjectId;
    respondedAt: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
    tableNumberSnapshot: { type: String, required: true, trim: true, maxlength: 30 },
    tableSessionId: { type: Schema.Types.ObjectId, ref: 'TableSession', required: true },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    customerName: { type: String, trim: true, maxlength: 100 },
    overallRating: { type: Number, required: true, min: 1, max: 5 },
    foodRating: { type: Number, required: true, min: 1, max: 5 },
    serviceRating: { type: Number, required: true, min: 1, max: 5 },
    cleanlinessRating: { type: Number, required: true, min: 1, max: 5 },
    ambienceRating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 1000 },
    itemRatings: [
      {
        menuItemId: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
      },
    ],
    ownerResponse: {
      text: { type: String, trim: true, maxlength: 600 },
      respondedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      respondedAt: { type: Date },
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.REVIEWS,
  }
);

reviewSchema.index({ restaurantId: 1, createdAt: -1 });
reviewSchema.index({ restaurantId: 1, overallRating: 1 });
// Prevent duplicate review per dining session
reviewSchema.index({ restaurantId: 1, tableSessionId: 1 }, { unique: true });

export const Review = mongoose.model<IReview>('Review', reviewSchema);
