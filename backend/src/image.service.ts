import { Injectable } from "@nestjs/common";
import { Canvas, createCanvas, loadImage } from "canvas";
import { extname, join } from "path";
import { formatText } from "./utils";
import { ConfigService } from "@nestjs/config";
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "fs";

const DEVICE_SCREEN_WIDTH = 320;
const DEVICE_SCREEN_HEIGHT = 240;

@Injectable()
export class ImageService {

    constructor(
        private readonly configService: ConfigService,
    ) { }

    async processAndSaveImage(file: Express.Multer.File, folderName: string, width: number): Promise<string> {
        try {
            const filename = Date.now() + '-' + Math.round(Math.random() * 1e5) + extname(file.originalname);
            console.log("filename", filename);
            const filePath = `files/images/${folderName}/${filename}`;
            await sharp(file.buffer)
                .resize(width) // Resize to 200px width for thumbnails
                .toFile(join(__dirname, this.configService.get<string>('NODE_ENV') === 'development' ? '/..' : '', filePath));
            writeFileSync(join(__dirname, this.configService.get<string>('NODE_ENV') === 'development' ? '/..' : '', filePath), file.buffer);
            return filePath;
        } catch (error) {
            console.log("Save images error", error);
        }
    }

    /** Encodages disponibles pour un écran: JPEG pour les dispositifs existants, BMP 8 bits pour nextpool. */
    encodeJpeg(canvas: Canvas): Buffer {
        return canvas.toBuffer('image/jpeg', { quality: 0.90 });
    }

    async generateMultilineTextImage(title: string, content: string, titleFontSize: number, contentFontSize: number, maxChars: number, type: string): Promise<Buffer> {
        return this.encodeJpeg(await this.buildMultilineTextCanvas(title, content, titleFontSize, contentFontSize, maxChars, type));
    }

    /**
     * Écran de texte simple. Renvoie le **canevas** et non une image encodée: l'appelant choisit
     * l'encodage selon le protocole du meuble, un JPEG envoyé en clair ou un BMP téléchargé par URL.
     */
    async buildMultilineTextCanvas(title: string, content: string, titleFontSize: number, contentFontSize: number, maxChars: number, type: string): Promise<Canvas> {
        const lineHeight = 30;
        try {
            // Create a canvas with the full dimensions
            const canvas = createCanvas(DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);
            const ctx = canvas.getContext('2d');
            //set background color
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);
            // Set font and color for the credits title and number
            ctx.fillStyle = type === 'success' ? '#32a852' : type === 'error' ? '#c71e29' : '#0c68c9';
            ctx.font = `${titleFontSize}px Arial`;
            ctx.textAlign = 'center';
            // Draw "Crédits" title
            ctx.fillText(title, 160, 35);
            // Draw content text
            ctx.fillStyle = 'rgb(0,0,0)';
            ctx.font = `${contentFontSize}px Arial`;
            ctx.textAlign = 'center';
            const text = formatText(content, maxChars);
            console.log("Text lines count", text.length);
            text.forEach((line: string, index) => {
                ctx.fillText(line, 160, 50 + lineHeight * (index + 1));
            });
            // Load the icon file and then render it on the screen.
            const iconPath = join(__dirname, this.configService.get<string>('NODE_ENV') === "development" ? '..' : '', 'files', `${type}.png`);
            await loadImage(iconPath).then((image) => {
                const { w, h, x, y } = {
                    w: 38,
                    h: 38,
                    x: 10,
                    y: 10
                    //x: 138,
                    //y: 195
                };
                ctx.drawImage(image, x, y, w, h);
            });
            return canvas;
        } catch (error) {
            console.error('Error generating payment success:', error);
            throw new Error('Failed to generate image');
        }
    }

    /**
     * Écran d'accueil d'un meuble à boutons physiques: un titre, une consigne, et les deux cas
     * d'usage présentés côte à côte, à l'emplacement où les autres écrans posent leurs boutons.
     *
     * Les libellés sont **dessinés**, et non chargés depuis `files/`: il n'existe aucun visuel
     * « nouvelle partie » ni « retour des boules », et un texte permet de les faire évoluer sans
     * refabriquer d'image.
     *
     */
    buildChoicesCanvas(title: string, hint: string, leftLabel: string, rightLabel: string): Canvas {
        try {
            const canvas = createCanvas(DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);

            ctx.fillStyle = '#0c68c9';
            ctx.font = '26px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(title, 160, 45);

            ctx.fillStyle = 'rgb(0,0,0)';
            ctx.font = '18px Arial';
            formatText(hint, 30).forEach((line: string, index: number) => {
                ctx.fillText(line, 160, 90 + 26 * index);
            });

            // Mêmes emplacement et gabarit que les visuels de boutons des autres écrans (150x34 en
            // y=200), pour que l'accueil et les écrans de choix se ressemblent.
            const CHOICE_WIDTH = 145;
            const drawChoice = (label: string, x: number) => {
                ctx.fillStyle = '#0c68c9';
                ctx.fillRect(x, 190, CHOICE_WIDTH, 40);
                ctx.fillStyle = 'white';
                // Réduction de la police tant que le libellé déborde: un texte tronqué serait pire
                // qu'un texte petit sur un écran de 320 px.
                let fontSize = 18;
                ctx.font = `${fontSize}px Arial`;
                while (ctx.measureText(label).width > CHOICE_WIDTH - 12 && fontSize > 10) {
                    fontSize -= 1;
                    ctx.font = `${fontSize}px Arial`;
                }
                ctx.fillText(label, x + CHOICE_WIDTH / 2, 216);
            };
            // 20 px d'écart entre les deux zones: accolées, elles se lisaient comme un seul bandeau.
            drawChoice(leftLabel, 10);
            drawChoice(rightLabel, 165);

            return canvas;
        } catch (error) {
            console.error("Echec de génération de l'écran d'accueil à boutons:", error);
            throw new Error('Failed to generate image');
        }
    }

    /**
     * Encode un canevas en BMP 8 bits (palette de 256 couleurs), seul format que le boîtier
     * nextpool sait télécharger. Ni `canvas` ni `sharp` ne savent l'écrire.
     *
     * Palette fixe: cube 6×6×6 (216 teintes) complété d'un dégradé de gris. Les écrans du
     * dispositif n'emploient qu'une poignée de couleurs franches sur fond blanc; seuls les bords
     * lissés du texte sont approchés, ce qui ne se voit pas sur une dalle de 320×240.
     *
     * Une table de correspondance 32×32×32 est construite une fois par image: sans elle, il
     * faudrait chercher la couleur la plus proche pour chacun des 76 800 pixels.
     */
    encodeBmp8(canvas: Canvas): Buffer {
        const width = canvas.width;
        const height = canvas.height;
        const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;

        // --- Palette ---
        const palette: [number, number, number][] = [];
        for (let r = 0; r < 6; r++)
            for (let g = 0; g < 6; g++)
                for (let b = 0; b < 6; b++)
                    palette.push([r * 51, g * 51, b * 51]);
        for (let i = palette.length; i < 256; i++) {
            const gray = Math.round((i - 216) * (255 / 39));
            palette.push([gray, gray, gray]);
        }

        // --- Table de correspondance couleur -> index, sur 5 bits par composante ---
        const lut = new Uint8Array(32 * 32 * 32);
        for (let r = 0; r < 32; r++) {
            for (let g = 0; g < 32; g++) {
                for (let b = 0; b < 32; b++) {
                    const target = [r * 8 + 4, g * 8 + 4, b * 8 + 4];
                    let best = 0;
                    let bestDistance = Infinity;
                    palette.forEach((color, index) => {
                        const distance = (color[0] - target[0]) ** 2 + (color[1] - target[1]) ** 2 + (color[2] - target[2]) ** 2;
                        if (distance < bestDistance) {
                            bestDistance = distance;
                            best = index;
                        }
                    });
                    lut[(r << 10) | (g << 5) | b] = best;
                }
            }
        }

        // --- Assemblage ---
        // Les lignes d'un BMP sont écrites de bas en haut et alignées sur 4 octets.
        const rowSize = Math.ceil(width / 4) * 4;
        const pixelDataSize = rowSize * height;
        const pixelDataOffset = 14 + 40 + 256 * 4;
        const file = Buffer.alloc(pixelDataOffset + pixelDataSize, 0);

        file.write('BM', 0, 'ascii');
        file.writeUInt32LE(file.length, 2);
        file.writeUInt32LE(pixelDataOffset, 10);
        file.writeUInt32LE(40, 14);          // taille de l'en-tête BITMAPINFOHEADER
        file.writeInt32LE(width, 18);
        file.writeInt32LE(height, 22);       // positif: lignes de bas en haut
        file.writeUInt16LE(1, 26);           // plans
        file.writeUInt16LE(8, 28);           // bits par pixel
        file.writeUInt32LE(0, 30);           // BI_RGB, aucune compression
        file.writeUInt32LE(pixelDataSize, 34);
        file.writeUInt32LE(256, 46);         // couleurs utilisées
        palette.forEach((color, index) => {
            const offset = 54 + index * 4;
            file[offset] = color[2];         // BMP stocke en BGR
            file[offset + 1] = color[1];
            file[offset + 2] = color[0];
        });

        for (let y = 0; y < height; y++) {
            const rowOffset = pixelDataOffset + (height - 1 - y) * rowSize;
            for (let x = 0; x < width; x++) {
                const source = (y * width + x) * 4;
                const key = ((rgba[source] >> 3) << 10) | ((rgba[source + 1] >> 3) << 5) | (rgba[source + 2] >> 3);
                file[rowOffset + x] = lut[key];
            }
        }
        return file;
    }

    /**
     * Écrit une image destinée à un dispositif sous `files/screens/` et renvoie son chemin public.
     * Le fichier est écrasé à chaque rafraîchissement: il ne s'agit pas d'un historique mais du
     * dernier écran envoyé, que le boîtier vient télécharger.
     */
    saveDeviceImage(filename: string, buffer: Buffer): string {
        const directory = join(__dirname, this.configService.get<string>('NODE_ENV') === 'development' ? '/..' : '', 'files', 'screens');
        mkdirSync(directory, { recursive: true });
        writeFileSync(join(directory, filename), buffer);
        return `/files/screens/${filename}`;
    }

    async generateMultilineTextImageWithButtons(title: string, content: string, contentFontSize: number, maxChars: number, leftButton: string, rightButton: string, type?: string): Promise<Buffer> {
        return this.encodeJpeg(await this.buildMultilineTextWithButtonsCanvas(title, content, contentFontSize, maxChars, leftButton, rightButton, type));
    }

    /** Écran de texte avec deux visuels de boutons. Renvoie le canevas, cf. buildMultilineTextCanvas(). */
    async buildMultilineTextWithButtonsCanvas(title: string, content: string, contentFontSize: number, maxChars: number, leftButton: string, rightButton: string, type?: string): Promise<Canvas> {
        const lineHeight = 30;
        try {
            // Create a canvas with the full dimensions
            const canvas = createCanvas(DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);
            const ctx = canvas.getContext('2d');
            //set background color
            ctx.fillStyle = 'white';
            ctx.fillRect(0, 0, DEVICE_SCREEN_WIDTH, DEVICE_SCREEN_HEIGHT);
            // Set font and color for the credits title and number
            ctx.fillStyle = type === 'success' ? '#32a852' : type === 'error' ? '#c71e29' : '#0c68c9';
            ctx.font = '24px Arial';
            ctx.textAlign = 'center';
            // Draw "Crédits" title
            ctx.fillText(title, 160, 35);
            // Draw content text
            ctx.fillStyle = 'rgb(0,0,0)';
            ctx.font = `${contentFontSize}px Arial`;
            ctx.textAlign = 'center';
            const text = formatText(content, maxChars);
            console.log("Text lines count", text.length);
            text.forEach((line: string, index) => {
                ctx.fillText(line, 160, 50 + lineHeight * (index + 1));
            });
            // Load the icon file and then render it on the screen.
            const iconPath = join(__dirname, this.configService.get<string>('NODE_ENV') === "development" ? '..' : '', 'files', `${type}.png`);
            await loadImage(iconPath).then((image) => {
                const { w, h, x, y } = {
                    w: 38,
                    h: 38,
                    x: 10,
                    y: 10
                    //x: 138,
                    //y: 195
                };
                ctx.drawImage(image, x, y, w, h);
            });
            // Load the left button file and then render it on the screen.
            const leftButtonPath = join(__dirname, this.configService.get<string>('NODE_ENV') === "development" ? '..' : '', 'files', `${leftButton}.png`);
            await loadImage(leftButtonPath).then((image) => {
                const { w, h, x, y } = {
                    w: 150,
                    h: 34,
                    x: 10,
                    y: 200
                    //x: 138,
                    //y: 195
                };
                ctx.drawImage(image, x, y, w, h);
            });
            // Load the left button file and then render it on the screen.
            const rightButtonPath = join(__dirname, this.configService.get<string>('NODE_ENV') === "development" ? '..' : '', 'files', `${rightButton}.png`);
            await loadImage(rightButtonPath).then((image) => {
                const { w, h, x, y } = {
                    w: 150,
                    h: 34,
                    x: 160,
                    y: 200
                    //x: 138,
                    //y: 195
                };
                ctx.drawImage(image, x, y, w, h);
            });
            // Convert the canvas to a buffer and return the image
            return canvas;
        } catch (error) {
            console.error('Error generating payment success:', error);
            throw new Error('Failed to generate image');
        }
    }
}