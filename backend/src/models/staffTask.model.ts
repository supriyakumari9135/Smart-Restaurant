import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';
import { SERVICE_REQUEST_STATUSES, ServiceRequestStatus } from './serviceRequest.model';

export const STAFF_TASK_TYPES = ['SERVING', 'CLEANING', 'ASSISTANCE', 'OTHER'] as const;
export type StaffTaskType = (typeof STAFF_TASK_TYPES)[number];
export type StaffTaskStatus = ServiceRequestStatus;
export const STAFF_TASK_PRIORITIES = ['NORMAL', 'HIGH'] as const;
export type StaffTaskPriority = (typeof STAFF_TASK_PRIORITIES)[number];

export interface IStaffTask extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  tableId?: mongoose.Types.ObjectId;
  tableNumberSnapshot?: string;
  tableSessionId?: mongoose.Types.ObjectId;
  taskType: StaffTaskType;
  title: string;
  description?: string;
  assignedToUserId?: mongoose.Types.ObjectId;
  assignedToName?: string;
  status: StaffTaskStatus;
  priority: StaffTaskPriority;
  createdBy?: mongoose.Types.ObjectId;
  acceptedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const staffTaskSchema = new Schema<IStaffTask>(
  {
    restaurantId: { type: Schema.Types.ObjectId, ref: 'Restaurant', required: true },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table' },
    tableNumberSnapshot: { type: String, trim: true, maxlength: 30 },
    tableSessionId: { type: Schema.Types.ObjectId, ref: 'TableSession' },
    taskType: {
      type: String,
      enum: ['SERVING', 'CLEANING', 'ASSISTANCE', 'OTHER'],
      default: 'OTHER',
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 400 },
    assignedToUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    assignedToName: { type: String, trim: true, maxlength: 120 },
    status: {
      type: String,
      enum: SERVICE_REQUEST_STATUSES,
      default: 'PENDING',
      required: true,
    },
    priority: {
      type: String,
      enum: ['NORMAL', 'HIGH'],
      default: 'NORMAL',
      required: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    acceptedAt: { type: Date },
    completedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.STAFF_TASKS,
  }
);

staffTaskSchema.index({ restaurantId: 1, status: 1, createdAt: -1 });
staffTaskSchema.index({ restaurantId: 1, assignedToUserId: 1, status: 1 });

export const StaffTask = mongoose.model<IStaffTask>('StaffTask', staffTaskSchema);
