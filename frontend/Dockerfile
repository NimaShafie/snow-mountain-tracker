# Use official Node.js image (Node 22 LTS; Node 18 is end-of-life), pinned by digest
FROM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498

# Set working directory
WORKDIR /app

# Add build args for NEXT_PUBLIC_* variables
ARG NEXT_PUBLIC_MAPBOX_API_KEY
ARG NEXT_PUBLIC_API_URL

# Make them available to Next.js at build time
ENV NEXT_PUBLIC_MAPBOX_API_KEY=$NEXT_PUBLIC_MAPBOX_API_KEY
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

# Install dependencies reproducibly from the lockfile
COPY package*.json ./
RUN npm ci

# Copy the rest of the application and build
COPY . .
RUN npm run build

# Give the runtime user ownership of the build output/cache, then drop root
RUN chown -R node:node /app/.next
USER node

# Expose port (default Next.js port)
EXPOSE 3000

# Start the app
CMD ["npm", "start"]
