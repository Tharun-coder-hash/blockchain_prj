const mongoose = require("mongoose");

const blockSchema = new mongoose.Schema({
    index: Number,
    timestamp: Date,
    transactions: Array,
    previousHash: String,
    hash: String
});

module.exports = mongoose.model("Block", blockSchema);