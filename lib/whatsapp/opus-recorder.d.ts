declare module "opus-recorder" {
  export default class Recorder {
    constructor(options: {
      encoderPath: string;
      numberOfChannels: number;
      encoderBitRate: number;
      encoderApplication: number;
    });
    sourceNode?: MediaStreamAudioSourceNode;
    ondataavailable: (data: Uint8Array<ArrayBuffer>) => void;
    start(): Promise<void>;
    stop(): Promise<void>;
    close(): Promise<void>;
  }
}
