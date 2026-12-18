import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    purchaseRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PurchaseRequest",
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      default: null,
      index: true,
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      trim: true,
      minlength: [1, "Message cannot be empty"],
      maxlength: [1000, "Message cannot exceed 1000 characters"],
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ purchaseRequestId: 1, createdAt: 1 });
messageSchema.index({ receiverId: 1, readAt: 1 });

messageSchema.methods.toSafeJSON = function toSafeJSON() {
  const sender =
    this.senderId && typeof this.senderId === "object" && this.senderId._id
      ? {
          id: this.senderId._id.toString(),
          name: this.senderId.name,
          role: this.senderId.role,
        }
      : { id: this.senderId?.toString?.() || null };

  const receiver =
    this.receiverId && typeof this.receiverId === "object" && this.receiverId._id
      ? {
          id: this.receiverId._id.toString(),
          name: this.receiverId.name,
          role: this.receiverId.role,
        }
      : { id: this.receiverId?.toString?.() || null };

  return {
    id: this._id.toString(),
    senderId: sender.id,
    receiverId: receiver.id,
    sender,
    receiver,
    purchaseRequestId: this.purchaseRequestId.toString(),
    orderId: this.orderId ? this.orderId.toString() : null,
    content: this.content,
    readAt: this.readAt,
    createdAt: this.createdAt,
  };
};

const Message = mongoose.model("Message", messageSchema);

export default Message;
