import { Router } from "express";
import { Readable } from "node:stream";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchR2VerbalObject, VerbalBookFileStorageError } from "../services/qudratVerbalBookFilesService";

// Preserve the existing public foundation-video URLs without shipping MP4s in Git.
// Only this curriculum namespace is exposed; R2 credentials never leave the server.
export function createFoundationAssetsRouter(fetchAsset = fetchR2VerbalObject) {
  const router = Router();
  const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
  const frontendArtifactRoots = [
    path.resolve(moduleDirectory, "../../qodratak"),
    path.resolve(moduleDirectory, "../../../qodratak"),
    path.resolve(process.cwd(), "artifacts/qodratak"),
    path.resolve(process.cwd(), "../qodratak"),
  ];
  router.use(async (request, response, next) => {
    const isVideo = /\.mp4$/i.test(request.path);
    const isComputerBankPdf = /^\/computer-banks\/exam-\d{2,3}\.pdf$/i.test(request.path);
    const isQuestionImage =
      /^\/computer-banks\/exam-\d{2,3}\/(?:background-removed\/)?(?:optimized\/)?question-\d{3}\.(?:jpe?g|png|webp)$/i.test(request.path);
    if (!["GET", "HEAD"].includes(request.method) || (!isVideo && !isQuestionImage && !isComputerBankPdf)) {
      next();
      return;
    }
    let relativePath: string;
    try {
      relativePath = decodeURIComponent(request.path).replace(/^\/+/, "");
    } catch {
      response.status(400).json({ message: "Invalid lesson media path." });
      return;
    }
    if (
      !/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.mp4$/i.test(relativePath) &&
      !/^computer-banks\/exam-\d{2,3}\/(?:background-removed\/)?(?:optimized\/)?question-\d{3}\.(?:jpe?g|png|webp)$/i.test(relativePath) &&
      !/^computer-banks\/exam-\d{2,3}\.pdf$/i.test(relativePath)
    ) {
      response.status(400).json({ message: "Invalid lesson media path." });
      return;
    }
    if (isComputerBankPdf) {
      const localCandidates = frontendArtifactRoots.flatMap((root) => [
        path.resolve(root, "dist/public/foundation/quantitative", relativePath),
        path.resolve(root, "public/foundation/quantitative", relativePath),
      ]);
      const localFile = localCandidates.find((candidate) => fs.existsSync(candidate));
      if (localFile) {
        response.setHeader("Cache-Control", "public, max-age=300");
        response.setHeader("Content-Type", "application/pdf");
        response.setHeader("Content-Disposition", `inline; filename="${path.basename(localFile)}"`);
        response.sendFile(localFile, (error) => {
          if (error && !response.headersSent) {
            response.status((error as any).statusCode || 500).json({ message: "Unable to read the exam PDF." });
          }
        });
        return;
      }
    }
    const controller = new AbortController();
    const abort = () => controller.abort();
    response.once("close", abort);
    const timeout = setTimeout(abort, 20_000);
    try {
      const upstream = await fetchAsset(`foundation/quantitative/${relativePath}`, {
        method: request.method as "GET" | "HEAD",
        range: request.header("range"),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (![200, 206, 416].includes(upstream.status)) {
        await upstream.body?.cancel();
        response.status(upstream.status === 404 ? 404 : 502)
          .json({ message: "Lesson media is temporarily unavailable." });
        return;
      }
      response.status(upstream.status);
      for (const header of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
        const value = upstream.headers.get(header);
        if (value) response.setHeader(header, value);
      }
      if (isQuestionImage) {
        const extension = relativePath.split(".").pop()?.toLowerCase();
        const contentType = extension === "png"
          ? "image/png"
          : extension === "webp"
            ? "image/webp"
            : "image/jpeg";
        response.setHeader("Content-Type", contentType);
      }
      if (isComputerBankPdf) {
        response.setHeader("Content-Type", "application/pdf");
        response.setHeader("Content-Disposition", `inline; filename="${path.basename(relativePath)}"`);
      }
      if (upstream.ok) {
        response.setHeader(
          "Cache-Control",
          isQuestionImage ? "public, max-age=31536000, immutable" : "public, max-age=300",
        );
      }
      if (request.method === "HEAD" || !upstream.body) {
        await upstream.body?.cancel();
        response.end();
        return;
      }
      const stream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      stream.once("error", () => response.destroy());
      response.once("close", () => stream.destroy());
      stream.pipe(response);
    } catch (error) {
      if (!response.destroyed && !response.headersSent) {
        response.status(error instanceof VerbalBookFileStorageError ? error.statusCode : 502)
          .json({ message: "Lesson media storage is unavailable." });
      }
    } finally {
      clearTimeout(timeout);
    }
  });
  return router;
}
