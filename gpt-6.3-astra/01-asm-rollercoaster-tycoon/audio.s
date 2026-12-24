.include "shared.s"
// Mono 22050 Hz signed PCM. All oscillator/filter state is owned by the callback.
.const
.p2align 3
format:
.double 22050.0
.long 0x6c70636d,12,2,1,2,1,16,0
.zerofill __DATA,__bss,audioQ,8,3
.zerofill __DATA,__bss,dsp,64,4
.text
.p2align 2
.globl audio_start
audio_start:
 save
 sub sp,sp,#16
 adrL x0,format
 adrL x1,fill
 mov x2,x28
 mov x3,#0
 mov x4,#0
 mov w5,#0
 adrL x6,audioQ
 bl _AudioQueueNewOutput
 cbnz w0,3f
 adrL x19,audioQ
 ldr x19,[x19]
 mov w20,#3
1:
 mov x0,x19
 mov w1,#1024
 mov x2,sp
 bl _AudioQueueAllocateBuffer
 cbnz w0,3f
 mov x0,x28
 mov x1,x19
 ldr x2,[sp]
 bl fill
 cbnz w0,3f
 subs w20,w20,#1
 b.gt 1b
 mov x0,x19
 mov x1,#0
 bl _AudioQueueStart
 cbnz w0,3f
 setv SOUNDOK,1
3:
 add sp,sp,#16
 restore

.globl audio_stop
audio_stop:
 save
 adrL x19,audioQ
 ldr x19,[x19]
 cbz x19,1f
 mov x0,x19
 mov w1,#1
 bl _AudioQueueStop
 mov x0,x19
 mov w1,#1
 bl _AudioQueueDispose
1: restore

fill:
 save
 mov x19,x0
 mov x20,x1
 mov x21,x2
 ldr x22,[x2,#8]
 mov w23,#512
 adrL x24,dsp
 ldp w0,w1,[x24]       // seed, low-pass memory
 ldp w2,w3,[x24,#8]    // envelope, event id
 ldp w4,w5,[x24,#16]   // phase, clack counter
 ldr w6,[x19,#SPEED]
 ldr w7,[x19,#CHAIN]
 ldr w8,[x19,#SECOND]
 cbz w8,10f
 ldr w8,[x19,#SPEED2]
 cmp w6,w8
 csel w6,w6,w8,hs
 ldr w8,[x19,#CHAIN2]
 orr w7,w7,w8
10:
 ldr w8,[x19,#RUN]
 cbnz w8,1f
 mov w6,#0
 mov w7,#0
1:
 // Single-consumer mailbox shared with the UI thread.
 add x9,x19,#SFX
2:
 ldaxr w10,[x9]
 stlxr w11,wzr,[x9]
 cbnz w11,2b
 cbz w10,3f
 mov w3,w10
 mov w2,#512
 cmp w3,#1
 b.eq 3f
 mov w2,#4096
 cmp w3,#2
 b.eq 3f
 mov w2,#16384
3:
 ldr w25,[x19,#MUTE]
 mov w26,#0x660d
 movk w26,#0x19,lsl #16
 ldp w12,w13,[x24,#28]  // source sample clock and decoder phase
 ldp w14,w15,[x24,#36]  // spectral magnitude and vocal excitation
 adrL x16,bellFrames
 ldr w17,[x19,#AMBIENCE]
Lsample:
 mul w0,w0,w26
 add w0,w0,#239
 asr w8,w0,#16
 sub w9,w8,w1
 add w1,w1,w9,asr #3
 // Filtered rail rumble and rising air hiss.
 asr w9,w8,#3
 add w9,w9,w1
 mul w9,w9,w6
 asr w9,w9,#10
 // Airy crowd shriek on fast descents. Two detuned resonances follow
 // the speed and noisy excitation, with no independent musical pattern.
 cmp w6,#48
 b.lo 4f
 ldr w10,[x19,#SIGNAL]
 cmp w10,#2
 b.ne 4f
 add w10,w6,w6,lsl #1
 add w10,w10,#330
 add w10,w10,w1,asr #7
 // Slow, uneven pitch bends over the rapid random modulation.
 ubfx w11,w4,#5,#8
 subs w11,w11,#128
 cneg w11,w11,lt
 add w10,w10,w11
 add w15,w15,w10
 and w10,w15,#0x3fff
 sub w10,w10,#0x2000
 cmp w10,#0
 cneg w10,w10,lt
 sub w10,w10,#0x1000
 add w9,w9,w10,asr #3
 add w11,w15,w15,lsr #3
 add w11,w11,w8,asr #6
 and w11,w11,#0x3fff
 sub w11,w11,#0x2000
 cmp w11,#0
 cneg w11,w11,lt
 sub w11,w11,#0x1000
 add w9,w9,w11,asr #3
4:
 add w4,w4,#1
 add w5,w5,#1
 cmp w5,#3280
 csel w5,w5,wzr,lo
 cbz w7,Lone
 // Two smaller strikes per chain link with different decay constants.
 mov w10,#315
 cmp w5,#315
 b.lo 7f
 sub w11,w5,#800
 cmp w11,#160
 b.hs Lone
 mov w10,#160
 sub w10,w10,w11
 b 8f
7:
 sub w10,w10,w5
8:
 mul w11,w10,w8
 add w9,w9,w11,asr #13
 lsl w10,w10,#1
 tst w4,#8
 cneg w10,w10,eq
 add w9,w9,w10
Lone:
 cbz w2,Lout
 sub w2,w2,#1
 cmp w3,#3
 b.eq Lblast
 cmp w3,#2
 b.eq Lsale
 mul w10,w8,w2
 add w9,w9,w10,asr #12
 b Lout
Lsale:
 // Metallic register bell, a decaying triangle and an inharmonic partial.
 and w10,w4,#15
 tst w4,#16
 eor w11,w10,#15
 csel w10,w10,w11,eq
 sub w10,w10,#8
 mov w11,#13
 mul w11,w11,w4
 tst w11,#64
 mov w11,#3
 cneg w11,w11,eq
 add w10,w10,w11
 mul w10,w10,w2
 add w9,w9,w10,asr #4
 b Lout
Lblast:
 add w10,w1,w8,asr #2
 mul w10,w10,w2
 add w9,w9,w10,asr #15
Lout:
 // Decode the measured Sound spectral frames. Twice the sample clock
 // gives exact 50 ms windows (alternating 1102 and 1103 samples).
 cbz w17,5f
 mov w10,#2205
 udiv w10,w12,w10
 add x10,x16,x10,lsl #1
 ldrb w11,[x10,#1]
 ldrb w10,[x10]
 lsl w11,w11,#8
 sub w11,w11,w14
 add w14,w14,w11,asr #6
 mov w11,#20
 madd w13,w10,w11,w13
 mov w11,#22050
 subs w10,w13,w11
 csel w13,w10,w13,hs
 // Continuous phase, piecewise parabolic approximation of the fundamental.
 mov w10,#11025
 sub w10,w13,w10
 cmp w10,#0
 cneg w11,w10,lt
 neg w11,w11
 mov w8,#11025
 add w11,w8,w11
 mul w10,w10,w11
 asr w10,w10,#10
 mul w10,w10,w14
 add w9,w9,w10,asr #19
 add w12,w12,#2
 mov w10,#0x1330
 movk w10,#8,lsl #16
 cmp w12,w10
 csel w12,w12,wzr,lo
5:
 cmp w25,#0
 csel w9,w9,wzr,eq
 strh w9,[x22],#2
 subs w23,w23,#1
 b.gt Lsample
 stp w0,w1,[x24]
 stp w2,w3,[x24,#8]
 stp w4,w5,[x24,#16]
 stp w12,w13,[x24,#28]
 stp w14,w15,[x24,#36]
 ldr w6,[x24,#24]
 add w6,w6,#1
 str w6,[x24,#24]
 mov w6,#1024
 str w6,[x21,#16]
 cbz x20,6f
 mov x0,x20
 mov x1,x21
 mov w2,#0
 mov x3,#0
 bl _AudioQueueEnqueueBuffer
6:
 restore

.globl audio_buffers
audio_buffers:
 adrL x0,dsp
 ldr w0,[x0,#24]
 ret

// Run the real sample loop with a private buffer, never opening an audio device.
.globl audio_check
audio_check:
 save
 sub sp,sp,#1056
 add x0,sp,#32
 str x0,[sp,#8]
 setv RUN,0
 setv SFX,0
 mov w19,#0
1:
 str w19,[x28,#MUTE]
 mov x0,x28
 mov x1,#0
 mov x2,sp
 bl fill
 mov w0,#512
 add x1,sp,#32
 mov w2,#0
2:
 ldrh w3,[x1],#2
 orr w2,w2,w3
 subs w0,w0,#1
 b.gt 2b
 cmp w2,#0
 cset w3,eq
 cmp w3,w19
 b.ne 3f
 add w19,w19,#1
 cmp w19,#2
 b.lt 1b
 mov w0,#0
 b 4f
3:
 mov w0,#1
4:
 add sp,sp,#1056
 restore

.const
wavMode: .asciz "wb"
waveHeader:
.ascii "RIFF"
.long 552996
.ascii "WAVEfmt "
.long 16
.short 1,1
.long 22050,44100
.short 2,16
.ascii "data"
.long 552960
.text
.p2align 2
// Headless loopback for quality checks, including the 12-second seam.
// Advance time at 60 Hz using a fractional sample accumulator.
.globl preview_audio
preview_audio:
 save
 sub sp,sp,#1056
 adrL x1,wavMode
 bl _fopen
 cbz x0,5f
 mov x19,x0
 adrL x0,waveHeader
 mov w1,#44
 mov w2,#1
 mov x3,x19
 bl _fwrite
 add x0,sp,#32
 str x0,[sp,#8]
 mov w20,#540
 mov w21,#0
 mov w22,#22050
 mov w23,#30720
1:
 add w21,w21,w23
2:
 cmp w21,w22
 b.lo 3f
 sub w21,w21,w22
 bl tick
 b 2b
3:
 mov x0,x28
 mov x1,#0
 mov x2,sp
 bl fill
 add x0,sp,#32
 mov w1,#1024
 mov w2,#1
 mov x3,x19
 bl _fwrite
 cmp w0,#1
 b.ne 4f
 subs w20,w20,#1
 b.ne 1b
4:
 mov x0,x19
 bl _fclose
 cbz w20,6f
5:
 mov w0,#1
6:
 add sp,sp,#1056
 restore
