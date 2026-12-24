import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGES } from '../config/languages.js';

const roomSchema = new mongoose.Schema(
  {
    roomId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    title: {
      type: String,
      default: 'Untitled Session',
      trim: true,
      maxlength: 120,
    },
    language: {
      type: String,
      default: 'javascript',
      enum: SUPPORTED_LANGUAGES,
    },
    yjsState: {
      type: Buffer,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Room = mongoose.model('Room', roomSchema);
