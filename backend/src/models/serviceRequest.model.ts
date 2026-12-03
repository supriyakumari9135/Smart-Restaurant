import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const SERVICE_REQUEST_TYPES = [
  'CALL_WAITER',
  'WATER',
  'CUTLERY',
  'TISSUE',
  'EXTRA_PLATE',
  'BILL',
  'ASSISTANCE',
] as const;
export type ServiceRequestType = (typeof SERVICE_REQUEST_TYPES)[number];

export const SERVICE_REQUEST_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export interface IServiceRequest extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  tableNumberSnapshot: string;
  tableSessionId: mongoose.Types.ObjectId;
  requestType: ServiceRequestType;
  description?: string;
  status: ServiceRequestStatus;
  assignedToUserId?: mongoose.Types.ObjectId;
  assignedToName?: string;
  acceptedAt?: Date;
  inProgressAt?: Date;
  completedAt?: Date;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const serviceRequestSchema = new Schema<IServiceRequest>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
    tableNumberSnapshot: { type: String, required: true, trim: true, maxlength: 30 },
    tableSessionId: { type: Schema.Types.ObjectId, ref: 'TableSession', required: true },
    requestType: { type: String, enum: SERVICE_REQUEST_TYPES, required: true },
    description: { type: String, trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: SERVICE_REQUEST_STATUSES,
      default: 'PENDING',
      required: true,
    },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedToName: { type: String, trim: true, maxlength: 120 },
    acceptedAt: { type: Date },
    inProgressAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.SERVICE_REQUESTS,
  }
);

serviceRequestSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
serviceRequestSchema.index({ restaurantId: 1, tableSessionId: 1, requestType: 1, status: 1 });

export const ServiceRequest = mongoose.model<IServiceRequest>(
  'ServiceRequest',
  serviceRequestSchema
);
