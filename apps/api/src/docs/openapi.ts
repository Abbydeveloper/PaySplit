export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "PaySplit API",
    version: "1.0.0",
    description:
      "Automated salary-splitting API with double-entry ledger, regional KYC, and dedicated virtual collection accounts.",
  },
  servers: [
    {
      url: "/api/v1",
      description: "PaySplit API v1",
    },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["System"],
        summary: "Health check",
        responses: {
          "200": {
            description: "Service is healthy",
          },
          "503": {
            description: "Database unavailable",
          },
        },
      },
    },
  },
} as const;
