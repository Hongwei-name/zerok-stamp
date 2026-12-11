import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import com.ykk4517.api.signing.common.pdf.PlatformStampEvidence;
import com.ykk4517.api.signing.common.pdf.ContractPdfFileName;
import com.ykk4517.api.signing.common.pdf.SafeContractPdf;
import com.ykk4517.api.signing.dto.StampValidation;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.PDResources;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.apache.pdfbox.util.Matrix;
import org.slf4j.LoggerFactory;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

class VerifyStamp {
    private static final String PARTY_A = "PARTY_A_OFFICIAL";

    public static void main(String[] args) throws Exception {
        if (LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME) instanceof Logger logger) logger.setLevel(Level.WARN);
        Path source = Path.of(args[0]);
        Path output = Path.of(args[1]);
        StampValidation settings = new StampValidation();
        settings.requireSeam = Boolean.valueOf(args[2]);
        settings.rules = new ArrayList<>();
        int markStart = 6 + 2 * Integer.parseInt(args[5]);
        for (int i = 6; i < markStart; i += 2) {
            StampValidation.Rule rule = new StampValidation.Rule();
            rule.page = Integer.valueOf(args[i]);
            rule.role = StampValidation.Role.valueOf(args[i + 1]);
            settings.rules.add(rule);
        }

        var positions = new LinkedHashMap<Integer, List<Mark>>();
        for (int i = markStart; i < args.length; i += 5) {
            positions.computeIfAbsent(Integer.parseInt(args[i]), key -> new ArrayList<>())
                .add(new Mark(args[i + 1], Float.parseFloat(args[i + 2]), Float.parseFloat(args[i + 3]),
                    Float.parseFloat(args[i + 4])));
        }

        byte[] original = Files.readAllBytes(source);
        try {
            stamp(original, output, settings, positions, Float.parseFloat(args[3]), Float.parseFloat(args[4]));
        } catch (IllegalArgumentException rejected) {
            result(rejected.getMessage());
            return;
        } catch (IOException rejected) {
            result("PDFBox 无法读取原件或章图，或无法增量保存");
            return;
        }
        byte[] candidate = Files.readAllBytes(output);
        if (candidate.length <= original.length ||
            !Arrays.equals(original, 0, original.length, candidate, 0, original.length)) {
            result("增量保存未完整保留签字原件");
            return;
        }
        try {
            SafeContractPdf.validateStamped(candidate);
        } catch (IllegalArgumentException rejected) {
            result("主系统拒绝该 PDF 的文件结构、大小或内容");
            return;
        }
        try {
            String sealNumber = ContractPdfFileName.readSealNumber(original);
            if (sealNumber == null || !sealNumber.equals(ContractPdfFileName.readSealNumber(candidate))) {
                result("主系统盖章校验流水号缺失或不一致");
                return;
            }
        } catch (IOException rejected) {
            result("无法读取主系统盖章校验流水号");
            return;
        }
        var missing = new ArrayList<StampValidation.Rule>();
        var evidence = PlatformStampEvidence.inspect(original, candidate, settings, true, missing::add);
        if (!missing.isEmpty()) {
            var rule = missing.get(0);
            result("第 " + rule.page + " 页未识别到足够多的独立主章（" + rule.role + "）");
        } else if (evidence == PlatformStampEvidence.Result.REVIEW_REQUIRED) {
            result("主章或骑缝章红色印迹不足，请检查章图透明留白、尺寸和骑缝章切片");
        } else {
            result("VERIFIED");
        }
    }

    private static void result(String value) {
        System.out.println("RESULT:" + value);
    }

    private static void stamp(byte[] original, Path output, StampValidation settings,
        Map<Integer, List<Mark>> positions, float size, float bottom)
        throws IOException {
        try (PDDocument pdf = Loader.loadPDF(original)) {
            int pageCount = pdf.getNumberOfPages();
            if (pageCount < 1 || pageCount > 100) throw new IllegalArgumentException("主系统仅接受 1–100 页的合同");
            Map<Integer, List<String>> placements = new LinkedHashMap<>();
            for (var rule : settings.rules) {
                if (rule.page > pageCount) throw new IllegalArgumentException("模板章位的页码超出合同页数");
                placements.computeIfAbsent(rule.page, key -> new ArrayList<>()).add(rule.role.name());
            }
            if (positions.keySet().stream().anyMatch(number -> number > pageCount))
                throw new IllegalArgumentException("手动章位的页码超出合同页数");
            if (!positions.isEmpty()) placements.clear();
            else if (placements.isEmpty()) placements.put(pageCount, List.of(PARTY_A));

            var images = new HashMap<String, PDImageXObject>();
            var changed = new LinkedHashSet<COSDictionary>();
            boolean seam = settings.requireSeam && pageCount > 1;
            for (int number = 1; number <= pageCount; number++) {
                var pageRoles = placements.getOrDefault(number, List.of());
                var pageMarks = positions.getOrDefault(number, List.of());
                if (!seam && pageRoles.isEmpty() && pageMarks.isEmpty()) continue;
                PDPage page = pdf.getPage(number - 1);
                var view = new VisualPage(page);
                copyPageResources(page);
                try (var stream = new PDPageContentStream(pdf, page, PDPageContentStream.AppendMode.APPEND, true, true)) {
                    stream.transform(view.transform());
                    if (seam) {
                        Path folder = output.getParent();
                        var image = image(pdf, images, folder, Files.exists(folder.resolve("seam.img")) ? "seam" : PARTY_A);
                        drawSeam(stream, view, image, number, pageCount);
                    }
                    drawMain(stream, view, pdf, images, output.getParent(), pageRoles, number, size, bottom);
                    for (var mark : pageMarks) {
                        drawMark(stream, view, image(pdf, images, output.getParent(), mark.role()), mark);
                    }
                }
                changed.add(page.getCOSObject());
            }
            // The document still carries the source's xref format as parsed by PDFBox.
            try (var stream = Files.newOutputStream(output)) {
                pdf.saveIncremental(stream, changed);
            }
        }
    }

    private static void copyPageResources(PDPage page) {
        PDResources existing = page.getResources();
        var copy = existing == null ? new COSDictionary() : new COSDictionary(existing.getCOSObject());
        var xobjects = copy.getCOSDictionary(COSName.XOBJECT);
        if (xobjects != null) copy.setItem(COSName.XOBJECT, new COSDictionary(xobjects));
        page.setResources(new PDResources(copy));
    }

    private static PDImageXObject image(PDDocument pdf, Map<String, PDImageXObject> images, Path dir, String role)
        throws IOException {
        var cached = images.get(role);
        if (cached != null) return cached;
        Path file = dir.resolve(role + ".img");
        if (!Files.isRegularFile(file)) throw new IllegalArgumentException("请上传 " + role + " 对应的印章图片");
        var image = PDImageXObject.createFromByteArray(pdf, Files.readAllBytes(file), role);
        images.put(role, image);
        return image;
    }

    private static void drawMain(PDPageContentStream stream, VisualPage view, PDDocument pdf,
        Map<String, PDImageXObject> images, Path folder, List<String> roles, int number, float size, float bottom)
        throws IOException {
        float margin = view.width() * 0.14f;
        float gap = Math.max(20, view.width() / 22);
        float innerWidth = view.width() - margin * 2;
        float width = Math.min(size, innerWidth);
        int columns = Math.max(1, (int) ((innerWidth + gap) / (width + gap)));
        for (int index = 0; index < roles.size(); index++) {
            var image = image(pdf, images, folder, roles.get(index));
            float scale = width / Math.max(image.getWidth(), image.getHeight());
            float rowBottom = bottom + (index / columns) * (width + gap);
            if (rowBottom + width > view.height()) throw new IllegalArgumentException("第 " + number + " 页容不下指定章位");
            float right = view.width() - margin - (index % columns) * (width + gap);
            stream.drawImage(image, right - image.getWidth() * scale, rowBottom,
                image.getWidth() * scale, image.getHeight() * scale);
        }
    }

    private static void drawSeam(PDPageContentStream stream, VisualPage view, PDImageXObject image,
        int number, int pageCount) throws IOException {
        float height = Math.min(122, view.height() * 0.18f);
        float width = height * image.getWidth() / image.getHeight();
        float slice = width / pageCount;
        if (slice > view.width() * 0.1f) throw new IllegalArgumentException("骑缝章图片过宽，请使用接近方形的图片");
        float bottom = (view.height() - height) / 2;
        stream.saveGraphicsState();
        stream.addRect(view.width() - slice, bottom, slice, height);
        stream.clip();
        stream.drawImage(image, view.width() - slice * number, bottom, width, height);
        stream.restoreGraphicsState();
    }

    private static void drawMark(PDPageContentStream stream, VisualPage view, PDImageXObject image, Mark mark)
        throws IOException {
        float scale = Math.min(mark.size() / Math.max(image.getWidth(), image.getHeight()),
            Math.min(view.width() / image.getWidth(), view.height() / image.getHeight()));
        float width = image.getWidth() * scale, height = image.getHeight() * scale;
        float x = Math.max(0, Math.min(view.width() - width, mark.x() * view.width() - width / 2));
        float y = Math.max(0, Math.min(view.height() - height, (1 - mark.y()) * view.height() - height / 2));
        stream.drawImage(image, x, y, width, height);
    }

    private record Mark(String role, float x, float y, float size) {}

    private record VisualPage(float width, float height, Matrix transform) {
        VisualPage(PDPage page) {
            this(page.getCropBox(), page.getRotation());
        }
        VisualPage(PDRectangle box, int rotation) {
            this(rotation == 90 || rotation == 270 ? box.getHeight() : box.getWidth(),
                rotation == 90 || rotation == 270 ? box.getWidth() : box.getHeight(), matrix(box, rotation));
        }
        private static Matrix matrix(PDRectangle box, int rotation) {
            float x = box.getLowerLeftX(), y = box.getLowerLeftY();
            return switch (rotation) {
                case 90 -> new Matrix(0, 1, -1, 0, box.getUpperRightX(), y);
                case 180 -> new Matrix(-1, 0, 0, -1, box.getUpperRightX(), box.getUpperRightY());
                case 270 -> new Matrix(0, -1, 1, 0, x, box.getUpperRightY());
                default -> Matrix.getTranslateInstance(x, y);
            };
        }
    }
}
