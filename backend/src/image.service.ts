import { Injectable } from "@nestjs/common";
import { createCanvas, loadImage } from "canvas";
import { extname, join } from "path";
import { formatText } from "./utils";
import { ConfigService } from "@nestjs/config";
import sharp from "sharp";
import { writeFileSync } from "fs";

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

    async generateMultilineTextImage(title: string, content: string, titleFontSize: number, contentFontSize: number, maxChars: number, type: string): Promise<Buffer> {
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
            // Convert the canvas to a buffer and return the image
            const finalImageBuffer: Buffer = canvas.toBuffer('image/jpeg', { quality: 0.90 });
            return finalImageBuffer;
        } catch (error) {
            console.error('Error generating payment success:', error);
            throw new Error('Failed to generate image');
        }
    }

    async generateMultilineTextImageWithButtons(title: string, content: string, contentFontSize: number, maxChars: number, leftButton: string, rightButton: string, type?: string): Promise<Buffer> {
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
            const finalImageBuffer: Buffer = canvas.toBuffer('image/jpeg', { quality: 0.90 });
            return finalImageBuffer;
        } catch (error) {
            console.error('Error generating payment success:', error);
            throw new Error('Failed to generate image');
        }
    }
}