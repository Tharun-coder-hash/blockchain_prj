const mongoose = require("mongoose");

const mempoolSchema = new mongoose.Schema({
    txId: { type: String, unique: true },
    type: String,
    from: String,
    to: String,
    amount: Number,
    timestamp: { type: Date, default: Date.now },
    signature: String
});

module.exports = mongoose.model("PendingTransaction", mempoolSchema);