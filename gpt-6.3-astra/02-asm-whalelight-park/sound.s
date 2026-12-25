// The text table is a bank of short-time spectral amplitudes generated
// from the original instrumental. It contains neither samples nor notes.
.const
.p2align 5
spectrum:
.include "theme.inc"
.p2align 3
monoPCM:
 .double 22050.0
 .long 0x6c70636d,12,2,1,2,1,16,0
waveHeader:
 .ascii "RIFF"
 .long 2028636
 .ascii "WAVEfmt "
 .long 16
 .short 1,1
 .long 22050,44100
 .short 2,16
 .ascii "data"
 .long 2028600
.zerofill __DATA,__bss,mixer,128,5
.zerofill __DATA,__bss,overlap,1024,5
.zerofill __DATA,__bss,blockSamples,1024,5
.zerofill __DATA,__bss,coeff,896,5
.zerofill __DATA,__bss,aq,8,3
.zerofill __DATA,__bss,outSamples,2048,4
.text
.p2align 2
// Inverse lapped cosine transform. Overlap-add cancels the folded half.
// x0..x17 only. Bins above 9.63 kHz are discarded by the analysis pass.
decodeBlock:
 A x0,mixer
 ldr w1,[x0]
 A x2,spectrum
 mov w3,#448
 madd x2,x1,x3,x2
 A x3,coeff
 mov x4,x3
 mov w5,#28
1:
 ldr q0,[x2],#16
 sshll v1.4s,v0.4h,#0
 sshll2 v2.4s,v0.8h,#0
 scvtf v1.4s,v1.4s
 scvtf v2.4s,v2.4s
 stp q1,q2,[x4],#32
 subs w5,w5,#1
 b.ne 1b
 A x4,basis
 A x5,overlap
 A x6,blockSamples
 mov w7,#0
2:
 mov x8,x3
 mov w9,#14
 movi v0.4s,#0
 movi v1.4s,#0
 movi v2.4s,#0
 movi v3.4s,#0
3:
 ldp q4,q5,[x8],#32
 ldp q6,q7,[x4],#32
 fmla v0.4s,v4.4s,v6.4s
 fmla v1.4s,v5.4s,v7.4s
 ldp q4,q5,[x8],#32
 ldp q6,q7,[x4],#32
 fmla v2.4s,v4.4s,v6.4s
 fmla v3.4s,v5.4s,v7.4s
 subs w9,w9,#1
 b.ne 3b
 fadd v0.4s,v0.4s,v1.4s
 fadd v2.4s,v2.4s,v3.4s
 fadd v0.4s,v0.4s,v2.4s
 faddp v0.4s,v0.4s,v0.4s
 faddp s0,v0.2s
 cmp w7,#256
 b.ge 4f
 ldr s1,[x5,x7,lsl #2]
 fadd s0,s0,s1
 fcvtns w9,s0
 str w9,[x6,x7,lsl #2]
 b 5f
4:
 str s0,[x5],#4
5:
 add w7,w7,#1
 cmp w7,#512
 b.ne 2b
 add w1,w1,#1
 str w1,[x0]
 ret

// x0 mono destination, w1 frame count. Mixer is private to the output
// thread. Same entry point and event consumption for the WAV writer.
synth:
 enter
 mov x19,x0
 mov w20,w1
 A x21,mixer
 A x22,blockSamples
 get w8,MUTE
 get w9,PAUSED
 orr w8,w8,w9
 cbz w8,1f
 lsl w1,w20,#1
 bl _bzero
 leave
1:
 add x8,x28,#FX
11:
 ldaxr w9,[x8]
 stlxr w10,wzr,[x8]
 cbnz w10,11b
 cbz w9,2f
 mov w10,#16384
 stp w10,w9,[x21,#20]
 str wzr,[x21,#28]
2:
 ldp w23,w24,[x21,#4]     // offset, sample clock
 ldp w25,w26,[x21,#12]    // random seed, swell
3:
 cbnz w24,4f
 str wzr,[x21]
 bl decodeBlock
 mov w23,#256
4:
 cmp w23,#256
 b.lo 5f
 bl decodeBlock
 mov w23,#0
5:
 ldr w0,[x22,w23,uxtw #2]
 get w1,NOBGM
 cmp w1,#0
 csel w0,w0,wzr,eq
 rng w25
 asr w1,w25,#16
 sub w2,w1,w26
 add w26,w26,w2,asr #6
 add w0,w0,w26,asr #4
 // Wheel rumble responds to train speed. A short thud at each tie.
 get w2,SPD
 cbz w2,6f
 ldr w3,[x21,#32]
 add w3,w3,w2
 str w3,[x21,#32]
 mul w4,w1,w2
 add w0,w0,w4,asr #15
 ubfx w3,w3,#8,#10
 cmp w3,#35
 b.hs 6f
 add w0,w0,w1,asr #5
6:
 ldp w3,w4,[x21,#20]
 cbz w3,8f
 ldr w5,[x21,#28]
 add w5,w5,#1
 str w5,[x21,#28]
 cmp w4,#2
 b.eq 7f
 cmp w4,#3
 b.eq 71f
 // Hammer: broadband transient and the damped return from the timber.
 mul w6,w1,w3
 add w0,w0,w6,asr #17
 mul w6,w26,w3
 add w0,w0,w6,asr #15
 sub w3,w3,w3,lsr #9
 b 75f
7:
 // Crowd swell at opening, tapered after the initial rush.
 ldr w6,[x21,#36]
 sub w7,w1,w6
 add w6,w6,w7,asr #3
 str w6,[x21,#36]
 sub w6,w6,w26
 mul w6,w6,w3
 add w0,w0,w6,asr #16
 sub w3,w3,w3,lsr #14
 b 75f
71:
 mul w6,w26,w3
 add w0,w0,w6,asr #14
 mul w6,w1,w3
 add w0,w0,w6,asr #18
 sub w3,w3,w3,lsr #12
75:
 sub w3,w3,#1
 str w3,[x21,#20]
8:
 mov w2,#29800
 neg w3,w2
 cmp w0,w2
 csel w0,w0,w2,lt
 cmp w0,w3
 csel w0,w0,w3,gt
 strh w0,[x19],#2
 add w23,w23,#1
 add w24,w24,#1
 I w8,1014300
 cmp w24,w8
 csel w24,w24,wzr,lo
 subs w20,w20,#1
 b.ne 3b
 stp w23,w24,[x21,#4]
 stp w25,w26,[x21,#12]
 leave

dumpAudio:
 enter
 A x1,writeMode
 bl _fopen
 cbz x0,9f
 mov x19,x0
 A x0,waveHeader
 mov x1,#44
 mov x2,#1
 mov x3,x19
 bl _fwrite
 cbz x0,8f
 mov w20,#0
1:
 and w21,w20,#1
 add w21,w21,#367
 A x0,outSamples
 mov w1,w21
 bl synth
 A x0,outSamples
 mov x1,#2
 mov w2,w21
 mov x3,x19
 bl _fwrite
 cmp w0,w21
 b.ne 8f
 bl tick
 add w20,w20,#1
 cmp w20,#LENGTH
 b.lt 1b
 mov x0,x19
 bl _fclose
 leave
8:
 mov x0,x19
 bl _fclose
9:
 mov w0,#1
 leave

startSound:
 enter
 sub sp,sp,#16
 A x0,monoPCM
 A x1,audioCallback
 mov x2,x28
 mov x3,#0
 mov x4,#0
 mov w5,#0
 A x6,aq
 bl _AudioQueueNewOutput
 cbnz w0,8f
 A x19,aq
 ldr x19,[x19]
 mov w20,#3
1:
 mov x0,x19
 mov w1,#1024
 mov x2,sp
 bl _AudioQueueAllocateBuffer
 cbnz w0,8f
 mov x0,x28
 mov x1,x19
 ldr x2,[sp]
 bl audioCallback
 cbnz w0,8f
 subs w20,w20,#1
 b.gt 1b
 mov x0,x19
 mov x1,#0
 bl _AudioQueueStart
 cbnz w0,8f
 set AUDIOOK,1
8:
 add sp,sp,#16
 leave

audioCallback:
 enter
 str x28,[sp,#-16]!
 mov x28,x0
 mov x19,x1
 mov x20,x2
 ldr x0,[x20,#8]
 mov w1,#512
 bl synth
 mov w8,#1024
 str w8,[x20,#16]
 get w8,FILLCOUNT
 add w8,w8,#1
 put w8,FILLCOUNT
 mov x0,x19
 mov x1,x20
 mov w2,#0
 mov x3,#0
 bl _AudioQueueEnqueueBuffer
 ldr x28,[sp],#16
 leave

stopSound:
 enter
 A x19,aq
 ldr x19,[x19]
 cbz x19,1f
 mov x0,x19
 mov w1,#1
 bl _AudioQueueStop
 mov x0,x19
 mov w1,#1
 bl _AudioQueueDispose
1: leave
