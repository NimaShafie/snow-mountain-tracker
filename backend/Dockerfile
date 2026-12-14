# Use official Node.js image (Node 22 LTS; Node 18 is end-of-life), pinned by digest
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498

# Set working directory
WORKDIR /app

# Install production dependencies reproducibly from the lockfile
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the backend code
COPY . .

# Drop root privileges for the runtime
USER node

# Expose the port used by the Express server
EXPOSE 5000

# Start the backend server
CMD ["node", "server.js"]
