const path = require("path");
const fs = require("fs");

const uploadDir = path.join(__dirname, "..", "tmp");

const ensureUploadDir = () => {
  fs.mkdirSync(uploadDir, { recursive: true });
};

module.exports = {
  uploadDir,
  ensureUploadDir
};
